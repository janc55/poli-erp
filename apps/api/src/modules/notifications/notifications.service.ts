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
import { CLINIC_PUBLIC, clinicWhatsappUrl } from './clinic-contact';
import {
  buildLabReadyEmail,
  buildImagingReadyEmail,
  escapeHtml,
  renderBrandEmail,
} from '../../shared/mail/email-layout';
import { sendTransactionalEmail } from '../../shared/mail/email-sender';

const REMINDER_1H_MINUTES = 60;
const REMINDER_24H_MINUTES = 24 * 60;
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
      const content = buildLabReadyEmail({
        doctorFirstName: order.doctor.firstName ?? 'doctor',
        orderNumber: order.orderNumber,
        patientName,
        clinicName: order.clinic.name,
        link,
      });

      await this.enqueue({
        clinicId: order.clinicId,
        patientId: order.patientId,
        labOrderId: order.id,
        type: NotificationType.LAB_RESULT_READY,
        recipient: order.doctor.email,
        subject: content.subject,
        bodyHtml: content.html,
        bodyText: content.text,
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
      const content = buildImagingReadyEmail({
        doctorFirstName: order.doctor.firstName ?? 'doctor',
        orderNumber: order.orderNumber,
        patientName,
        clinicName: order.clinic.name,
        link,
      });

      await this.enqueue({
        clinicId: order.clinicId,
        patientId: order.patientId,
        imagingOrderId: order.id,
        type: NotificationType.IMAGING_REPORT_READY,
        recipient: order.doctor.email,
        subject: content.subject,
        bodyHtml: content.html,
        bodyText: content.text,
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

    const reminders = [
      { key: '24h', hours: 24, minutes: REMINDER_24H_MINUTES },
      { key: '1h', hours: 1, minutes: REMINDER_1H_MINUTES },
    ];
    for (const reminder of reminders) {
      const reminderAt = new Date(
        appointment.dateTime.getTime() - reminder.minutes * 60_000,
      );
      if (reminderAt.getTime() <= Date.now()) continue;

      const content = this.buildReminder(appointment, reminder.hours);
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
        dedupeKey: `appointment:${appointment.id}:reminder:${reminder.key}:${appointment.dateTime.toISOString()}`,
      });
    }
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
    return sendTransactionalEmail({
      to: message.recipient,
      subject: message.subject,
      html: message.bodyHtml,
      text: message.bodyText,
    });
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
    const code = appointment.id.slice(0, 8).toUpperCase();
    const body = `
      <p style="margin:0 0 14px;">Hola <strong>${this.escape(appointment.patient.firstName)}</strong>:</p>
      <p style="margin:0 0 14px;">Recibimos tu <strong>solicitud de cita</strong> en <strong>${this.escape(CLINIC_PUBLIC.name)}</strong>. Estos son los datos registrados:</p>
      ${details}
      <div style="margin:16px 0;padding:12px 14px;border-radius:10px;background-color:#FFF7ED;border:1px solid #FED7AA;color:#9A3412;font-size:14px;line-height:1.55;">
        <strong>Tu cita aún no está confirmada.</strong> El personal de recepción revisará la disponibilidad y se comunicará contigo para confirmarla.
      </div>
      <p style="margin:0 0 14px;">Si necesitas adelantar la gestión, comunícate al <strong>${this.escape(CLINIC_PUBLIC.phone)}</strong> o al WhatsApp <strong>${this.escape(CLINIC_PUBLIC.whatsapp)}</strong>.</p>
    `;
    return {
      subject: `Solicitud de cita recibida · ${date} ${time}`,
      html: renderBrandEmail({
        title: 'Solicitud de cita recibida',
        badge: 'Solicitud recibida',
        preheader: `Recibimos tu solicitud para el ${date} a las ${time}. Pendiente de confirmación.`,
        body,
        cta: {
          label: 'Consultar por WhatsApp',
          url: clinicWhatsappUrl(
            `Hola, quisiera consultar por mi solicitud de cita ${code} del ${date} a las ${time}.`,
          ),
        },
      }),
      text: this.textBookingRequest(appointment, date, time),
    };
  }

  private buildConfirmation(
    appointment: AppointmentForNotification,
  ): EmailContent {
    const { date, time } = this.formatAppointment(appointment);
    const details = this.detailsHtml(appointment, date, time);
    const code = appointment.id.slice(0, 8).toUpperCase();
    const body = `
      <p style="margin:0 0 14px;">Hola <strong>${this.escape(appointment.patient.firstName)}</strong>:</p>
      <p style="margin:0 0 14px;">Tu cita en <strong>${this.escape(CLINIC_PUBLIC.name)}</strong> quedó confirmada. Te esperamos.</p>
      ${details}
      <p style="margin:0 0 14px;">Te recomendamos llegar 10 minutos antes. Si no puedes asistir, comunícate al <strong>${this.escape(CLINIC_PUBLIC.phone)}</strong> o al WhatsApp <strong>${this.escape(CLINIC_PUBLIC.whatsapp)}</strong>.</p>
    `;
    return {
      subject: `Cita confirmada · ${date} ${time}`,
      html: renderBrandEmail({
        title: 'Cita confirmada',
        badge: 'Cita confirmada',
        preheader: `Tu cita del ${date} a las ${time} en ${CLINIC_PUBLIC.name} quedó confirmada.`,
        body,
        cta: {
          label: 'Consultar por WhatsApp',
          url: clinicWhatsappUrl(
            `Hola, quisiera consultar por mi cita confirmada ${code} del ${date} a las ${time}.`,
          ),
        },
        note: '<strong>Recuerda:</strong> llega con anticipación y presenta tu documento de identidad. Si necesitas reprogramar, avísanos con tiempo.',
      }),
      text: this.textConfirmation(appointment, date, time),
    };
  }

  private buildReminder(
    appointment: AppointmentForNotification,
    hours = 1,
  ): EmailContent {
    const { date, time } = this.formatAppointment(appointment);
    const details = this.detailsHtml(appointment, date, time);
    const code = appointment.id.slice(0, 8).toUpperCase();
    const lead = hours === 24 ? 'mañana' : 'en 1 hora';
    const leadText = hours === 24 ? 'en 24 horas' : 'en 1 hora';
    const body = `
      <p style="margin:0 0 14px;">Hola <strong>${this.escape(appointment.patient.firstName)}</strong>:</p>
      <p style="margin:0 0 14px;">Te recordamos que tu cita es <strong>${leadText}</strong>.</p>
      ${details}
      <p style="margin:0 0 14px;">Si no puedes asistir, avísanos al <strong>${this.escape(CLINIC_PUBLIC.phone)}</strong> o al WhatsApp <strong>${this.escape(CLINIC_PUBLIC.whatsapp)}</strong>.</p>
    `;
    return {
      subject: `Recordatorio: tu cita es ${lead} a las ${time}`,
      html: renderBrandEmail({
        title: 'Recordatorio de cita',
        badge: 'Recordatorio',
        preheader: `Tu cita en ${CLINIC_PUBLIC.name} es ${leadText} a las ${time}.`,
        body,
        cta: {
          label: 'Consultar por WhatsApp',
          url: clinicWhatsappUrl(
            `Hola, quisiera consultar por mi cita ${code} de ${leadText} a las ${time}.`,
          ),
        },
      }),
      text: this.textReminder(appointment, date, time, hours),
    };
  }

  private buildRescheduled(
    appointment: AppointmentForNotification,
  ): EmailContent {
    const { date, time } = this.formatAppointment(appointment);
    const details = this.detailsHtml(appointment, date, time);
    const code = appointment.id.slice(0, 8).toUpperCase();
    const body = `
      <p style="margin:0 0 14px;">Hola <strong>${this.escape(appointment.patient.firstName)}</strong>:</p>
      <p style="margin:0 0 14px;">Tu cita fue <strong>reprogramada</strong> para la nueva fecha y hora:</p>
      ${details}
      <p style="margin:0 0 14px;">Si la nueva fecha no te sirve, contáctanos al <strong>${this.escape(CLINIC_PUBLIC.phone)}</strong> o al WhatsApp <strong>${this.escape(CLINIC_PUBLIC.whatsapp)}</strong>.</p>
    `;
    return {
      subject: `Cita reprogramada · ${date} ${time}`,
      html: renderBrandEmail({
        title: 'Cita reprogramada',
        badge: 'Cita reprogramada',
        preheader: `Tu cita fue reprogramada para el ${date} a las ${time}.`,
        body,
        cta: {
          label: 'Consultar por WhatsApp',
          url: clinicWhatsappUrl(
            `Hola, quisiera consultar por mi cita reprogramada ${code} del ${date} a las ${time}.`,
          ),
        },
      }),
      text: this.textRescheduled(appointment, date, time),
    };
  }

  private detailsHtml(
    appointment: AppointmentForNotification,
    date: string,
    time: string,
  ) {
    const doctor = `${appointment.doctor.firstName} ${appointment.doctor.lastName}`.trim();
    const rows: Array<[string, string]> = [
      ['Fecha', date],
      ['Hora', time],
      ['Médico', doctor],
      ['Especialidad', appointment.specialty.name],
    ];
    if (appointment.room?.name) {
      rows.push(['Consultorio', appointment.room.name]);
    }
    rows.push(['Lugar', CLINIC_PUBLIC.address]);
    rows.push(['Código', appointment.id.slice(0, 8).toUpperCase()]);

    const rowsHtml = rows
      .map(([label, value], index) => {
        const border =
          index < rows.length - 1
            ? 'border-bottom:1px solid #EEF0F3;'
            : '';
        return `<tr>
          <td style="padding:9px 0;${border}color:#58595B;font-size:13px;line-height:1.4;width:38%;vertical-align:top;">${this.escape(label)}</td>
          <td style="padding:9px 0;${border}color:#111827;font-size:14px;line-height:1.4;font-weight:600;vertical-align:top;">${this.escape(value)}</td>
        </tr>`;
      })
      .join('');

    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:18px 0 20px;background-color:#F8FAFC;border:1px solid #E5E7EB;border-radius:12px;">
      <tr><td style="padding:6px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">
          ${rowsHtml}
        </table>
      </td></tr>
    </table>`;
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
    hours = 1,
  ) {
    const leadText = hours === 24 ? 'en 24 horas' : 'en 1 hora';
    return `Hola ${appointment.patient.firstName}:

Te recordamos que tu cita es ${leadText}.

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
    return escapeHtml(value);
  }

  private maskEmail(value: string) {
    const [user, domain] = value.split('@');
    if (!domain) return value;
    return `${user.slice(0, 2)}***@${domain}`;
  }
}
