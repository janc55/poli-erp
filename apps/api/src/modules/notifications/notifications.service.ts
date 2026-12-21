import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import {
  AppointmentStatus,
  ImagingOrderSource,
  LabOrderSource,
  NotificationStatus,
  NotificationType,
  Prisma,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { NotificationQueryDto } from './dto/notification-query.dto';
import { CLINIC_PUBLIC, EMAIL_FROM, EMAIL_FROM_NAME } from './clinic-contact';

const REMINDER_MINUTES = 60;
const BATCH_SIZE = 20;
const SCHEDULER_INTERVAL_MS = 30_000;

interface AppointmentForNotification {
  id: string;
  clinicId: string;
  dateTime: Date;
  duration: number;
  status: AppointmentStatus;
  bookedOnline: boolean;
  clinic: { name: string; timezone: string };
  patient: {
    id: string;
    firstName: string;
    lastName: string;
    email: string | null;
    deletedAt: Date | null;
    notificationPreferences: Array<{ email: boolean }>;
  };
  doctor: { firstName: string; lastName: string };
  specialty: { name: string };
  room: { name: string } | null;
}

interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Notifications');
  private timer: NodeJS.Timeout | null = null;
  private processing = false;
  private lastCleanup = 0;

  constructor(private prisma: PrismaService) {}

  onModuleInit() {
    if ((process.env.NOTIFICATIONS_ENABLED ?? 'true') === 'false') return;
    if (
      (process.env.NOTIFICATIONS_DRY_RUN ?? 'false') !== 'true' &&
      !process.env.RESEND_API_KEY
    ) {
      this.logger.warn(
        'RESEND_API_KEY no configurada: los correos se registrarán como dry-run.',
      );
    }
    this.timer = setInterval(() => {
      void this.processDueMessages();
    }, SCHEDULER_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async list(clinicId: string, query: NotificationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where = {
      clinicId,
      ...(query.appointmentId && { appointmentId: query.appointmentId }),
      ...(query.status && { status: query.status as NotificationStatus }),
    };

    const [data, total] = await Promise.all([
      this.prisma.notificationMessage.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          type: true,
          status: true,
          recipient: true,
          subject: true,
          scheduledAt: true,
          sentAt: true,
          lastError: true,
          provider: true,
          attempts: true,
          maxAttempts: true,
          createdAt: true,
          patient: { select: { id: true, firstName: true, lastName: true } },
          appointment: { select: { id: true, dateTime: true, status: true } },
          labOrder: { select: { id: true, orderNumber: true } },
          imagingOrder: { select: { id: true, orderNumber: true } },
        },
      }),
      this.prisma.notificationMessage.count({ where }),
    ]);

    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async retry(clinicId: string, id: string) {
    const message = await this.prisma.notificationMessage.findFirst({
      where: { id, clinicId },
    });
    if (!message) throw new NotFoundException('Notificación no encontrada');

    await this.prisma.notificationMessage.update({
      where: { id },
      data: {
        status: NotificationStatus.PENDING,
        scheduledAt: new Date(),
        attempts: 0,
        lastError: null,
      },
    });
    await this.processDueMessages();
    return { success: true };
  }

  async resendConfirmation(clinicId: string, appointmentId: string) {
    const appointment = await this.loadAppointment(appointmentId, clinicId);
    if (!appointment) throw new NotFoundException('Cita no encontrada');
    if (
      appointment.bookedOnline &&
      appointment.status === AppointmentStatus.SCHEDULED
    ) {
      throw new BadRequestException(
        'La solicitud aún está pendiente de confirmación por recepción',
      );
    }
    if (!this.canEmail(appointment)) {
      throw new BadRequestException(
        'El paciente no tiene email o no acepta notificaciones por correo',
      );
    }

    const content = this.buildConfirmation(appointment);
    await this.enqueue({
      clinicId,
      patientId: appointment.patient.id,
      appointmentId: appointment.id,
      type: NotificationType.CONFIRMATION,
      recipient: appointment.patient.email as string,
      subject: content.subject,
      bodyHtml: content.html,
      bodyText: content.text,
      scheduledAt: new Date(),
      dedupeKey: `appointment:${appointment.id}:manual:${Date.now()}`,
    });
    await this.processDueMessages();
    return { success: true };
  }

  async onAppointmentCreated(appointmentId: string) {
    try {
      const appointment = await this.loadAppointment(appointmentId);
      if (!appointment || !this.canEmail(appointment)) return;
      if (
        appointment.bookedOnline &&
        appointment.status === AppointmentStatus.SCHEDULED
      ) {
        await this.enqueueBookingRequest(appointment);
        return;
      }
      await this.enqueueConfirmation(appointment);
      await this.enqueueReminder(appointment);
    } catch (error) {
      this.logger.error(
        `No se pudo crear la notificación de la cita ${appointmentId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async onAppointmentConfirmed(appointmentId: string) {
    try {
      const appointment = await this.loadAppointment(appointmentId);
      if (!appointment || !this.canEmail(appointment)) return;
      await this.enqueueConfirmation(appointment);
      await this.enqueueReminder(appointment);
    } catch (error) {
      this.logger.error(
        `No se pudo confirmar la notificación de la cita ${appointmentId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async onAppointmentRescheduled(appointmentId: string) {
    try {
      await this.cancelPendingForAppointment(appointmentId);
      const appointment = await this.loadAppointment(appointmentId);
      if (!appointment || !this.canEmail(appointment)) return;

      const content = this.buildRescheduled(appointment);
      await this.enqueue({
        clinicId: appointment.clinicId,
        appointmentId: appointment.id,
        patientId: appointment.patient.id,
        type: NotificationType.RESCHEDULED,
        recipient: appointment.patient.email as string,
        subject: content.subject,
        bodyHtml: content.html,
        bodyText: content.text,
        scheduledAt: new Date(),
        dedupeKey: `appointment:${appointment.id}:rescheduled:${appointment.dateTime.toISOString()}`,
      });
      await this.enqueueReminder(appointment);
    } catch (error) {
      this.logger.error(
        `No se pudo crear la notificación de reprogramación ${appointmentId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async onAppointmentCancelled(appointmentId: string) {
    try {
      await this.cancelPendingForAppointment(appointmentId);
    } catch (error) {
      this.logger.error(
        `No se pudieron cancelar las notificaciones de la cita ${appointmentId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async onLabOrderCompleted(labOrderId: string) {
    try {
      const order = await this.prisma.labOrder.findFirst({
        where: { id: labOrderId },
        include: {
          clinic: { select: { name: true } },
          patient: { select: { firstName: true, lastName: true } },
          doctor: { select: { email: true, firstName: true, lastName: true } },
        },
      });
      if (
        !order ||
        order.source !== LabOrderSource.INTERNAL ||
        !order.doctor?.email
      ) {
        return;
      }

      const webUrl = process.env.WEB_URL ?? 'http://localhost:3000';
      const link = `${webUrl}/lab-orders/${order.id}`;
      const patientName =
        `${order.patient?.firstName ?? ''} ${order.patient?.lastName ?? ''}`.trim();
      const subject = `Resultados de laboratorio disponibles · ${order.orderNumber}`;
      const text = [
        `Hola ${order.doctor.firstName ?? 'doctor'},`,
        '',
        `Los resultados de la orden ${order.orderNumber} del paciente ${patientName} ya están validados y disponibles en ${order.clinic.name}.`,
        '',
        `Puedes revisarlos en: ${link}`,
        '',
        'Por seguridad, este correo no incluye valores clínicos. Ingresa al sistema para ver el detalle.',
      ].join('\n');
      const html = `
        <p>Hola ${order.doctor.firstName ?? 'doctor'},</p>
        <p>Los resultados de la orden <strong>${order.orderNumber}</strong> del paciente <strong>${patientName}</strong> ya están validados y disponibles en ${order.clinic.name}.</p>
        <p>Puedes revisarlos en: <a href="${link}">${link}</a></p>
        <p>Por seguridad, este correo no incluye valores clínicos. Ingresa al sistema para ver el detalle.</p>
      `;

      await this.enqueue({
        clinicId: order.clinicId,
        patientId: order.patientId,
        labOrderId: order.id,
        type: NotificationType.LAB_RESULT_READY,
        recipient: order.doctor.email,
        subject,
        bodyHtml: html,
        bodyText: text,
        scheduledAt: new Date(),
        dedupeKey: `lab-order:${order.id}:result-ready`,
      });
    } catch (error) {
      this.logger.error(
        `No se pudo crear el aviso de resultados de laboratorio ${labOrderId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async onImagingOrderCompleted(imagingOrderId: string) {
    try {
      const order = await this.prisma.imagingOrder.findFirst({
        where: { id: imagingOrderId },
        include: {
          clinic: { select: { name: true } },
          patient: { select: { firstName: true, lastName: true } },
          doctor: { select: { email: true, firstName: true, lastName: true } },
        },
      });
      if (
        !order ||
        order.source !== ImagingOrderSource.INTERNAL ||
        !order.doctor?.email
      ) {
        return;
      }

      const webUrl = process.env.WEB_URL ?? 'http://localhost:3000';
      const link = `${webUrl}/imaging-orders/${order.id}`;
      const patientName =
        `${order.patient?.firstName ?? ''} ${order.patient?.lastName ?? ''}`.trim();
      const subject = `Informe de imagenología disponible · ${order.orderNumber}`;
      const text = [
        `Hola ${order.doctor.firstName ?? 'doctor'},`,
        '',
        `El informe de la orden de imagenología ${order.orderNumber} del paciente ${patientName} ya está validado y disponible en ${order.clinic.name}.`,
        '',
        `Puedes revisarlo en: ${link}`,
        '',
        'Por seguridad, este correo no incluye hallazgos clínicos. Ingresa al sistema para ver el detalle.',
      ].join('\n');
      const html = `
        <p>Hola ${order.doctor.firstName ?? 'doctor'},</p>
        <p>El informe de la orden <strong>${order.orderNumber}</strong> del paciente <strong>${patientName}</strong> ya está validado y disponible en ${order.clinic.name}.</p>
        <p>Puedes revisarlo en: <a href="${link}">${link}</a></p>
        <p>Por seguridad, este correo no incluye hallazgos clínicos. Ingresa al sistema para ver el detalle.</p>
      `;

      await this.enqueue({
        clinicId: order.clinicId,
        patientId: order.patientId,
        imagingOrderId: order.id,
        type: NotificationType.IMAGING_REPORT_READY,
        recipient: order.doctor.email,
        subject,
        bodyHtml: html,
        bodyText: text,
        scheduledAt: new Date(),
        dedupeKey: `imaging-order:${order.id}:report-ready`,
      });
    } catch (error) {
      this.logger.error(
        `No se pudo crear el aviso de informe de imagenología ${imagingOrderId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private async cancelPendingForAppointment(appointmentId: string) {
    await this.prisma.notificationMessage.updateMany({
      where: {
        appointmentId,
        status: NotificationStatus.PENDING,
      },
      data: { status: NotificationStatus.CANCELLED },
    });
  }

  private canEmail(appointment: AppointmentForNotification) {
    if (!appointment.patient?.email) return false;
    if (appointment.patient.deletedAt) return false;
    const preference = appointment.patient.notificationPreferences[0];
    return preference ? preference.email : true;
  }

  private async enqueueBookingRequest(appointment: AppointmentForNotification) {
    const content = this.buildBookingRequest(appointment);
    await this.enqueue({
      clinicId: appointment.clinicId,
      appointmentId: appointment.id,
      patientId: appointment.patient.id,
      type: NotificationType.BOOKING_REQUEST,
      recipient: appointment.patient.email as string,
      subject: content.subject,
      bodyHtml: content.html,
      bodyText: content.text,
      scheduledAt: new Date(),
      dedupeKey: `appointment:${appointment.id}:booking-request`,
    });
  }

  private async enqueueConfirmation(appointment: AppointmentForNotification) {
    const content = this.buildConfirmation(appointment);
    await this.enqueue({
      clinicId: appointment.clinicId,
      appointmentId: appointment.id,
      patientId: appointment.patient.id,
      type: NotificationType.CONFIRMATION,
      recipient: appointment.patient.email as string,
      subject: content.subject,
      bodyHtml: content.html,
      bodyText: content.text,
      scheduledAt: new Date(),
      dedupeKey: `appointment:${appointment.id}:confirmation`,
    });
  }

  private async enqueueReminder(appointment: AppointmentForNotification) {
    if (
      appointment.status === AppointmentStatus.CANCELLED ||
      appointment.status === AppointmentStatus.COMPLETED ||
      appointment.status === AppointmentStatus.NO_SHOW
    ) {
      return;
    }

    const reminderAt = new Date(
      appointment.dateTime.getTime() - REMINDER_MINUTES * 60_000,
    );
    if (reminderAt.getTime() <= Date.now()) return;

    const content = this.buildReminder(appointment);
    await this.enqueue({
      clinicId: appointment.clinicId,
      appointmentId: appointment.id,
      patientId: appointment.patient.id,
      type: NotificationType.REMINDER,
      recipient: appointment.patient.email as string,
      subject: content.subject,
      bodyHtml: content.html,
      bodyText: content.text,
      scheduledAt: reminderAt,
      dedupeKey: `appointment:${appointment.id}:reminder:${appointment.dateTime.toISOString()}`,
    });
  }

  private async enqueue(input: {
    clinicId: string;
    patientId?: string;
    appointmentId?: string;
    labOrderId?: string;
    imagingOrderId?: string;
    type: NotificationType;
    recipient: string;
    subject: string;
    bodyHtml: string;
    bodyText: string;
    scheduledAt: Date;
    dedupeKey: string;
  }) {
    try {
      await this.prisma.notificationMessage.create({
        data: {
          clinicId: input.clinicId,
          patientId: input.patientId,
          appointmentId: input.appointmentId,
          labOrderId: input.labOrderId,
          imagingOrderId: input.imagingOrderId,
          type: input.type,
          recipient: input.recipient,
          subject: input.subject,
          bodyHtml: input.bodyHtml,
          bodyText: input.bodyText,
          scheduledAt: input.scheduledAt,
          dedupeKey: input.dedupeKey,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return;
      }
      this.logger.error(
        `No se pudo encolar el correo ${input.dedupeKey}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private async loadAppointment(appointmentId: string, clinicId?: string) {
    return this.prisma.appointment.findFirst({
      where: { id: appointmentId, ...(clinicId && { clinicId }) },
      include: {
        clinic: { select: { name: true, timezone: true } },
        patient: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            deletedAt: true,
            notificationPreferences: { select: { email: true } },
          },
        },
        doctor: { select: { firstName: true, lastName: true } },
        specialty: { select: { name: true } },
        room: { select: { name: true } },
      },
    });
  }

  async processDueMessages() {
    if (this.processing) return;
    this.processing = true;
    try {
      const due = await this.prisma.notificationMessage.findMany({
        where: {
          status: NotificationStatus.PENDING,
          scheduledAt: { lte: new Date() },
        },
        orderBy: { scheduledAt: 'asc' },
        take: BATCH_SIZE,
        select: { id: true },
      });

      for (const candidate of due) {
        await this.processMessage(candidate.id);
      }

      await this.maybeCleanup();
    } catch (error) {
      this.logger.error(
        'Error procesando la cola de notificaciones',
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.processing = false;
    }
  }

  private async processMessage(messageId: string) {
    const claimed = await this.prisma.notificationMessage.updateMany({
      where: { id: messageId, status: NotificationStatus.PENDING },
      data: {
        status: NotificationStatus.PROCESSING,
        attempts: { increment: 1 },
      },
    });
    if (claimed.count === 0) return;

    const message = await this.prisma.notificationMessage.findUnique({
      where: { id: messageId },
    });
    if (!message) return;

    try {
      if (message.type === NotificationType.REMINDER && message.appointmentId) {
        const appointment = await this.prisma.appointment.findUnique({
          where: { id: message.appointmentId },
          select: { status: true, dateTime: true },
        });
        if (
          !appointment ||
          appointment.status === AppointmentStatus.CANCELLED ||
          appointment.status === AppointmentStatus.COMPLETED ||
          appointment.status === AppointmentStatus.NO_SHOW
        ) {
          await this.prisma.notificationMessage.update({
            where: { id: message.id },
            data: { status: NotificationStatus.CANCELLED },
          });
          return;
        }
        if (
          appointment.dateTime.getTime() <
          Date.now() - 30 * 60_000
        ) {
          await this.prisma.notificationMessage.update({
            where: { id: message.id },
            data: { status: NotificationStatus.SKIPPED },
          });
          return;
        }
      }

      const result = await this.sendEmail(message);

      await this.prisma.notificationMessage.update({
        where: { id: message.id },
        data: {
          status: NotificationStatus.SENT,
          sentAt: new Date(),
          provider: result.provider,
          providerMessageId: result.providerMessageId,
          lastError: null,
        },
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const exhausted = message.attempts >= message.maxAttempts;
      await this.prisma.notificationMessage.update({
        where: { id: message.id },
        data: {
          status: exhausted
            ? NotificationStatus.FAILED
            : NotificationStatus.PENDING,
          scheduledAt: exhausted
            ? message.scheduledAt
            : new Date(Date.now() + message.attempts * 5 * 60_000),
          lastError: errorMessage.slice(0, 500),
        },
      });
      this.logger.warn(
        `Fallo enviando ${message.type} a ${this.maskEmail(message.recipient)}: ${errorMessage}`,
      );
    }
  }

  private async sendEmail(message: {
    recipient: string;
    subject: string;
    bodyHtml: string;
    bodyText: string;
  }) {
    const apiKey = process.env.RESEND_API_KEY;
    if (
      (process.env.NOTIFICATIONS_DRY_RUN ?? 'false') === 'true' ||
      !apiKey
    ) {
      this.logger.log(
        `[DRY RUN] ${message.subject} -> ${this.maskEmail(message.recipient)}`,
      );
      return { provider: 'dry-run', providerMessageId: 'dry-run' };
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${EMAIL_FROM_NAME} <${EMAIL_FROM}>`,
        to: [message.recipient],
        subject: message.subject,
        html: message.bodyHtml,
        text: message.bodyText,
        ...(process.env.RESEND_REPLY_TO && {
          reply_to: process.env.RESEND_REPLY_TO,
        }),
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Resend ${response.status}: ${body.slice(0, 300)}`);
    }

    const data = (await response.json()) as { id?: string };
    return { provider: 'resend', providerMessageId: data.id ?? null };
  }

  private async maybeCleanup() {
    if (Date.now() - this.lastCleanup < 24 * 60 * 60_000) return;
    this.lastCleanup = Date.now();
    const days = Number(process.env.NOTIFICATIONS_RETENTION_DAYS ?? 90);
    if (!Number.isFinite(days) || days <= 0) return;
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60_000);
    await this.prisma.notificationMessage.deleteMany({
      where: {
        createdAt: { lt: cutoff },
        status: {
          in: [
            NotificationStatus.SENT,
            NotificationStatus.FAILED,
            NotificationStatus.CANCELLED,
            NotificationStatus.SKIPPED,
          ],
        },
      },
    });
  }

  private buildBookingRequest(
    appointment: AppointmentForNotification,
  ): EmailContent {
    const { date, time } = this.formatAppointment(appointment);
    const details = this.detailsHtml(appointment, date, time);
    const body = `
      <p>Hola <strong>${this.escape(appointment.patient.firstName)}</strong>:</p>
      <p>Recibimos tu <strong>solicitud de cita</strong> en
      <strong>${this.escape(CLINIC_PUBLIC.name)}</strong>.</p>
      ${details}
      <p><strong>Tu cita aún no está confirmada.</strong> El personal de recepción
      revisará la disponibilidad y se comunicará contigo para confirmarla. Si
      necesitas adelantar la gestión, comunícate al
      <strong>${this.escape(CLINIC_PUBLIC.phone)}</strong> o al WhatsApp
      <strong>${this.escape(CLINIC_PUBLIC.whatsapp)}</strong>.</p>
    `;
    return {
      subject: `Solicitud de cita recibida · ${date} ${time}`,
      html: this.layout('Solicitud de cita recibida', body),
      text: this.textBookingRequest(appointment, date, time),
    };
  }

  private buildConfirmation(
    appointment: AppointmentForNotification,
  ): EmailContent {
    const { date, time } = this.formatAppointment(appointment);
    const details = this.detailsHtml(appointment, date, time);
    const body = `
      <p>Hola <strong>${this.escape(appointment.patient.firstName)}</strong>:</p>
      <p>Tu cita en <strong>${this.escape(CLINIC_PUBLIC.name)}</strong> quedó confirmada.</p>
      ${details}
      <p>Te recomendamos llegar 10 minutos antes. Si no puedes asistir, comunícate al
      <strong>${this.escape(CLINIC_PUBLIC.phone)}</strong> o al WhatsApp
      <strong>${this.escape(CLINIC_PUBLIC.whatsapp)}</strong>.</p>
    `;
    return {
      subject: `Cita confirmada · ${date} ${time}`,
      html: this.layout('Cita confirmada', body),
      text: this.textConfirmation(appointment, date, time),
    };
  }

  private buildReminder(appointment: AppointmentForNotification): EmailContent {
    const { date, time } = this.formatAppointment(appointment);
    const details = this.detailsHtml(appointment, date, time);
    const body = `
      <p>Hola <strong>${this.escape(appointment.patient.firstName)}</strong>:</p>
      <p>Te recordamos que tu cita es <strong>en 1 hora</strong>.</p>
      ${details}
      <p>Si no puedes asistir, avísanos al <strong>${this.escape(CLINIC_PUBLIC.phone)}</strong>
      o al WhatsApp <strong>${this.escape(CLINIC_PUBLIC.whatsapp)}</strong>.</p>
    `;
    return {
      subject: `Recordatorio: tu cita es hoy a las ${time}`,
      html: this.layout('Recordatorio de cita', body),
      text: this.textReminder(appointment, date, time),
    };
  }

  private buildRescheduled(
    appointment: AppointmentForNotification,
  ): EmailContent {
    const { date, time } = this.formatAppointment(appointment);
    const details = this.detailsHtml(appointment, date, time);
    const body = `
      <p>Hola <strong>${this.escape(appointment.patient.firstName)}</strong>:</p>
      <p>Tu cita fue <strong>reprogramada</strong> para la nueva fecha y hora:</p>
      ${details}
      <p>Si la nueva fecha no te sirve, contáctanos al
      <strong>${this.escape(CLINIC_PUBLIC.phone)}</strong> o al WhatsApp
      <strong>${this.escape(CLINIC_PUBLIC.whatsapp)}</strong>.</p>
    `;
    return {
      subject: `Cita reprogramada · ${date} ${time}`,
      html: this.layout('Cita reprogramada', body),
      text: this.textRescheduled(appointment, date, time),
    };
  }

  private detailsHtml(
    appointment: AppointmentForNotification,
    date: string,
    time: string,
  ) {
    const doctor = `${appointment.doctor.firstName} ${appointment.doctor.lastName}`.trim();
    const room = appointment.room?.name
      ? `<tr><td style="padding:4px 0;color:#64748b">Consultorio</td><td style="padding:4px 0;font-weight:600">${this.escape(appointment.room.name)}</td></tr>`
      : '';
    return `
      <table role="presentation" style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px">
        <tr><td style="padding:4px 0;color:#64748b">Fecha</td><td style="padding:4px 0;font-weight:600">${this.escape(date)}</td></tr>
        <tr><td style="padding:4px 0;color:#64748b">Hora</td><td style="padding:4px 0;font-weight:600">${this.escape(time)}</td></tr>
        <tr><td style="padding:4px 0;color:#64748b">Médico</td><td style="padding:4px 0;font-weight:600">${this.escape(doctor)}</td></tr>
        <tr><td style="padding:4px 0;color:#64748b">Especialidad</td><td style="padding:4px 0;font-weight:600">${this.escape(appointment.specialty.name)}</td></tr>
        ${room}
        <tr><td style="padding:4px 0;color:#64748b">Lugar</td><td style="padding:4px 0;font-weight:600">${this.escape(CLINIC_PUBLIC.address)}</td></tr>
        <tr><td style="padding:4px 0;color:#64748b">Código</td><td style="padding:4px 0;font-family:monospace">${appointment.id.slice(0, 8).toUpperCase()}</td></tr>
      </table>
    `;
  }

  private layout(title: string, body: string) {
    return `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">
      <div style="background:#911A1C;color:#ffffff;padding:24px;text-align:center">
        <h1 style="margin:0;font-size:22px">${this.escape(CLINIC_PUBLIC.name)}</h1>
        <p style="margin:4px 0 0;font-size:13px;opacity:.9">${this.escape(CLINIC_PUBLIC.address)}</p>
      </div>
      <div style="padding:24px;font-size:15px;line-height:1.6">
        <h2 style="margin:0 0 12px;font-size:18px;color:#911A1C">${this.escape(title)}</h2>
        ${body}
      </div>
      <div style="padding:16px 24px;background:#f8fafc;color:#64748b;font-size:12px;text-align:center">
        <p style="margin:0 0 4px">Teléfono: ${this.escape(CLINIC_PUBLIC.phone)} · WhatsApp: ${this.escape(CLINIC_PUBLIC.whatsapp)}</p>
        <p style="margin:0">${this.escape(CLINIC_PUBLIC.website)}</p>
      </div>
    </div>
  </body>
</html>`;
  }

  private textBookingRequest(
    appointment: AppointmentForNotification,
    date: string,
    time: string,
  ) {
    return `Hola ${appointment.patient.firstName}:

Recibimos tu solicitud de cita en ${CLINIC_PUBLIC.name}.

Fecha: ${date}
Hora: ${time}
Médico: ${appointment.doctor.firstName} ${appointment.doctor.lastName}
Especialidad: ${appointment.specialty.name}
Lugar: ${CLINIC_PUBLIC.address}
Código: ${appointment.id.slice(0, 8).toUpperCase()}

Tu cita aún no está confirmada. El personal de recepción revisará la disponibilidad y se comunicará contigo para confirmarla. Si necesitas adelantar la gestión, comunícate al ${CLINIC_PUBLIC.phone} o al WhatsApp ${CLINIC_PUBLIC.whatsapp}.

${CLINIC_PUBLIC.website}`;
  }

  private textConfirmation(
    appointment: AppointmentForNotification,
    date: string,
    time: string,
  ) {
    return `Hola ${appointment.patient.firstName}:

Tu cita en ${CLINIC_PUBLIC.name} quedó confirmada.

Fecha: ${date}
Hora: ${time}
Médico: ${appointment.doctor.firstName} ${appointment.doctor.lastName}
Especialidad: ${appointment.specialty.name}
Lugar: ${CLINIC_PUBLIC.address}
Código: ${appointment.id.slice(0, 8).toUpperCase()}

Te recomendamos llegar 10 minutos antes. Si no puedes asistir, comunícate al ${CLINIC_PUBLIC.phone} o al WhatsApp ${CLINIC_PUBLIC.whatsapp}.

${CLINIC_PUBLIC.website}`;
  }

  private textReminder(
    appointment: AppointmentForNotification,
    date: string,
    time: string,
  ) {
    return `Hola ${appointment.patient.firstName}:

Te recordamos que tu cita es en 1 hora.

Fecha: ${date}
Hora: ${time}
Médico: ${appointment.doctor.firstName} ${appointment.doctor.lastName}
Especialidad: ${appointment.specialty.name}
Lugar: ${CLINIC_PUBLIC.address}

Si no puedes asistir, avísanos al ${CLINIC_PUBLIC.phone} o al WhatsApp ${CLINIC_PUBLIC.whatsapp}.

${CLINIC_PUBLIC.website}`;
  }

  private textRescheduled(
    appointment: AppointmentForNotification,
    date: string,
    time: string,
  ) {
    return `Hola ${appointment.patient.firstName}:

Tu cita fue reprogramada.

Fecha: ${date}
Hora: ${time}
Médico: ${appointment.doctor.firstName} ${appointment.doctor.lastName}
Especialidad: ${appointment.specialty.name}
Lugar: ${CLINIC_PUBLIC.address}
Código: ${appointment.id.slice(0, 8).toUpperCase()}

Si la nueva fecha no te sirve, contáctanos al ${CLINIC_PUBLIC.phone} o al WhatsApp ${CLINIC_PUBLIC.whatsapp}.

${CLINIC_PUBLIC.website}`;
  }

  private formatAppointment(appointment: AppointmentForNotification) {
    const timeZone = appointment.clinic.timezone || 'America/La_Paz';
    const date = new Intl.DateTimeFormat('es-BO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone,
    }).format(appointment.dateTime);
    const time = new Intl.DateTimeFormat('es-BO', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(appointment.dateTime);
    return {
      date: date.charAt(0).toUpperCase() + date.slice(1),
      time,
    };
  }

  private escape(value: string) {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private maskEmail(value: string) {
    const [user, domain] = value.split('@');
    if (!domain) return value;
    return `${user.slice(0, 2)}***@${domain}`;
  }
}
