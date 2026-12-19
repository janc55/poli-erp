import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AppointmentStatus,
  AppointmentType,
  Prisma,
  QueueStatus,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { QueueGateway } from '../queue/queue.gateway';
import { AuditService } from '../../shared/audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CreateAppointmentDto,
  RescheduleAppointmentDto,
  UpdateAppointmentDto,
} from './dto/appointment.dto';
import { PaginationQueryDto } from '../../shared/dto/pagination.dto';
import type { AuthUser } from '../../shared/decorators/current-user.decorator';
import {
  calendarDateRange,
  dayBoundsForDateKey,
  normalizedDateKey,
  zonedDayBounds,
} from '../../shared/time/clinic-time';

type SlotDb = Pick<
  Prisma.TransactionClient,
  'doctorSchedule' | 'holiday' | 'appointment'
>;

@Injectable()
export class AppointmentsService {
  constructor(
    private prisma: PrismaService,
    private queueGateway: QueueGateway,
    private audit: AuditService,
    private notifications: NotificationsService,
  ) {}

  async findAll(clinicId: string, query: PaginationQueryDto, user?: AuthUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where = {
      clinicId,
      ...(user?.role === 'DOCTOR' && { doctorId: user.id }),
      ...(query.search && {
        OR: [
          { patient: { firstName: { contains: query.search, mode: 'insensitive' as const } } },
          { patient: { lastName: { contains: query.search, mode: 'insensitive' as const } } },
          { patient: { dni: { contains: query.search } } },
        ],
      }),
      ...(query.status && { status: query.status as AppointmentStatus }),
    };

    const [data, total] = await Promise.all([
      this.prisma.appointment.findMany({
        where,
        skip,
        take: limit,
        include: {
          patient: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              dni: true,
              phone: true,
              email: true,
              birthDate: true,
            },
          },
          doctor: { select: { id: true, firstName: true, lastName: true } },
          specialty: true,
          queueEntry: true,
        },
        orderBy: { dateTime: 'asc' },
      }),
      this.prisma.appointment.count({ where }),
    ]);

    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(clinicId: string, id: string, user?: AuthUser) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, clinicId },
      include: {
        patient: true,
        doctor: { select: { id: true, firstName: true, lastName: true, email: true } },
        specialty: true,
        room: true,
        queueEntry: true,
        medicalRecord: { select: { id: true } },
      },
    });
    if (!appointment) throw new NotFoundException('Cita no encontrada');
    if (user?.role === 'DOCTOR' && appointment.doctorId !== user.id) {
      throw new ForbiddenException('No tienes acceso a esta cita');
    }
    return { success: true, data: appointment };
  }

  async create(
    clinicId: string,
    userId: string,
    dto: CreateAppointmentDto,
    user?: AuthUser,
  ) {
    // Verificar disponibilidad
    await this.checkSlotAvailability(
      clinicId,
      dto.doctorId,
      dto.dateTime,
      dto.duration ?? 30,
      dto.roomId,
      undefined,
      this.canOverbook(user),
    );

    const appointment = await this.prisma.appointment.create({
      data: {
        clinicId,
        patientId: dto.patientId,
        doctorId: dto.doctorId,
        specialtyId: dto.specialtyId,
        roomId: dto.roomId,
        dateTime: new Date(dto.dateTime),
        duration: dto.duration ?? 30,
        type: dto.type ?? AppointmentType.IN_PERSON,
        reason: dto.reason,
        notes: dto.notes,
      },
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'Appointment',
      entityId: appointment.id,
      newData: appointment,
    });

    await this.notifications.onAppointmentCreated(appointment.id);

    return { success: true, data: appointment };
  }

  async update(
    clinicId: string,
    id: string,
    dto: UpdateAppointmentDto,
    user?: AuthUser,
  ) {
    const existing = await this.findOne(clinicId, id, user);
    if (existing.data.status === AppointmentStatus.CANCELLED) {
      throw new BadRequestException('No se puede modificar una cita cancelada');
    }
    if (dto.dateTime || dto.doctorId || dto.roomId) {
      await this.checkSlotAvailability(
        clinicId,
        dto.doctorId ?? existing.data.doctorId,
        dto.dateTime ?? existing.data.dateTime.toISOString(),
        dto.duration ?? existing.data.duration,
        dto.roomId ?? existing.data.roomId ?? undefined,
        id,
        this.canOverbook(user),
      );
    }
    const updated = await this.prisma.appointment.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.dateTime && { dateTime: new Date(dto.dateTime) }),
      },
    });

    const dateChanged =
      Boolean(dto.dateTime) &&
      new Date(dto.dateTime as string).getTime() !==
        existing.data.dateTime.getTime();

    if (dateChanged) {
      await this.notifications.onAppointmentRescheduled(id);
    } else if (dto.status === AppointmentStatus.CONFIRMED) {
      await this.notifications.onAppointmentConfirmed(id);
    } else if (
      dto.status === AppointmentStatus.CANCELLED ||
      dto.status === AppointmentStatus.COMPLETED ||
      dto.status === AppointmentStatus.NO_SHOW
    ) {
      await this.notifications.onAppointmentCancelled(id);
    }

    return { success: true, data: updated };
  }

  async cancel(clinicId: string, id: string, reason: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, clinicId },
    });
    if (!appointment) throw new NotFoundException('Cita no encontrada');
    if (appointment.status === AppointmentStatus.CANCELLED) {
      throw new BadRequestException('La cita ya está cancelada');
    }
    if (appointment.status === AppointmentStatus.IN_PROGRESS) {
      throw new BadRequestException('No se puede cancelar una consulta que ya está en progreso. Debe finalizar la consulta.');
    }

    const updated = await this.prisma.appointment.update({
      where: { id },
      data: {
        status: AppointmentStatus.CANCELLED,
        cancellationReason: reason,
      },
    });
    await this.notifications.onAppointmentCancelled(id);
    return { success: true, data: updated };
  }

  async reschedule(
    clinicId: string,
    id: string,
    dto: RescheduleAppointmentDto,
    user?: AuthUser,
  ) {
    const existing = await this.prisma.appointment.findFirst({
      where: { id, clinicId },
    });
    if (!existing) throw new NotFoundException('Cita no encontrada');
    if (existing.status === AppointmentStatus.CANCELLED) {
      throw new BadRequestException('No se puede reprogramar una cita cancelada');
    }

    await this.checkSlotAvailability(
      clinicId,
      existing.doctorId,
      dto.newDateTime,
      existing.duration,
      existing.roomId ?? undefined,
      id,
      this.canOverbook(user),
    );

    const newAppointment = await this.prisma.appointment.create({
      data: {
        clinicId: existing.clinicId,
        patientId: existing.patientId,
        doctorId: existing.doctorId,
        specialtyId: existing.specialtyId,
        roomId: existing.roomId,
        dateTime: new Date(dto.newDateTime),
        duration: existing.duration,
        type: existing.type,
        reason: existing.reason,
        notes: existing.notes,
        rescheduledFromId: existing.id,
      },
    });

    await this.prisma.appointment.update({
      where: { id },
      data: { status: AppointmentStatus.CANCELLED, cancellationReason: `Reprogramada → ${newAppointment.id}` },
    });

    await this.notifications.onAppointmentCancelled(existing.id);
    await this.notifications.onAppointmentRescheduled(newAppointment.id);

    return { success: true, data: newAppointment };
  }

  async checkIn(clinicId: string, appointmentId: string, actorId?: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, clinicId },
      include: { queueEntry: true },
    });
    if (!appointment) throw new NotFoundException('Cita no encontrada');
    if (appointment.queueEntry) {
      throw new BadRequestException('La cita ya tiene check-in registrado');
    }

    // El turno se reinicia por día calendario y por sede.
    const now = new Date();
    const queueDate = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
    );

    const result = await this.assignQueueTurn(
      clinicId,
      appointmentId,
      queueDate,
      actorId,
    );

    this.queueGateway.emitQueueUpdate(clinicId, appointment.specialtyId);

    return {
      success: true,
      data: { appointment: result.updated, queueEntry: result.queueEntry },
    };
  }

  private async assignQueueTurn(
    clinicId: string,
    appointmentId: string,
    queueDate: Date,
    actorId?: string,
  ) {
    const maxAttempts = 5;

    for (let attempt = 1; ; attempt++) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            const appointment = await tx.appointment.findFirst({
              where: { id: appointmentId, clinicId },
              include: { queueEntry: true },
            });
            if (!appointment) {
              throw new NotFoundException('Cita no encontrada');
            }
            if (appointment.queueEntry) {
              throw new BadRequestException(
                'La cita ya tiene check-in registrado',
              );
            }

            const lastTurn = await tx.queueEntry.findFirst({
              where: {
                clinicId,
                specialtyId: appointment.specialtyId,
                queueDate,
              },
              orderBy: { turnNumber: 'desc' },
              select: { turnNumber: true },
            });

            const turnNumber = (lastTurn?.turnNumber ?? 0) + 1;

            const updated = await tx.appointment.update({
              where: { id: appointmentId },
              data: { status: AppointmentStatus.CHECKED_IN },
            });

            const queueEntry = await tx.queueEntry.create({
              data: {
                appointmentId,
                clinicId,
                queueDate,
                turnNumber,
                specialtyId: appointment.specialtyId,
                status: QueueStatus.WAITING,
              },
            });

            if (actorId) {
              await this.audit.log(
                {
                  userId: actorId,
                  action: 'CHECK_IN',
                  entity: 'Appointment',
                  entityId: appointmentId,
                  newData: {
                    queueEntryId: queueEntry.id,
                    turnNumber,
                    queueDate: queueDate.toISOString(),
                  },
                },
                tx,
              );
            }

            return { updated, queueEntry };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        if (this.isRetryableTurnError(error) && attempt < maxAttempts) {
          continue;
        }
        throw error;
      }
    }
  }

  private isRetryableTurnError(error: unknown): boolean {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
      return false;
    }
    // P2002: unique constraint (turno tomado por otra transacción).
    // P2034: write conflict/deadlock en transacción serializable.
    return error.code === 'P2002' || error.code === 'P2034';
  }

  async confirm(clinicId: string, id: string, actorId?: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.appointment.findFirst({
        where: { id, clinicId },
      });
      if (!existing) throw new NotFoundException('Cita no encontrada');
      if (existing.status === AppointmentStatus.CANCELLED) {
        throw new BadRequestException('No se puede confirmar una cita cancelada');
      }
      if (existing.status === AppointmentStatus.CONFIRMED) {
        return { appointment: existing, changed: false };
      }

      // Las solicitudes en línea compiten por el horario sin bloquear la agenda
      // hasta que recepción las confirma. Se serializa por médico y fecha para
      // evitar confirmar dos solicitudes en el mismo horario.
      const dateKey = zonedDayBounds(
        existing.dateTime,
        await this.getClinicTimezone(clinicId),
      ).dateKey;
      const lockKey = `public-booking:${clinicId}:${existing.doctorId}:${dateKey}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}), 0)`;

      if (
        existing.status === AppointmentStatus.SCHEDULED &&
        existing.bookedOnline
      ) {
        await this.checkSlotAvailability(
          clinicId,
          existing.doctorId,
          existing.dateTime.toISOString(),
          existing.duration,
          existing.roomId ?? undefined,
          id,
          false,
          tx,
        );
      }

      const previousStatus = existing.status;
      const confirmed = await tx.appointment.update({
        where: { id },
        data: { status: AppointmentStatus.CONFIRMED },
      });
      if (actorId) {
        await this.audit.log({
          userId: actorId,
          action: 'UPDATE',
          entity: 'Appointment',
          entityId: id,
          oldData: { status: previousStatus },
          newData: { status: confirmed.status },
        });
      }
      return { appointment: confirmed, changed: true };
    });

    if (result.changed) {
      await this.notifications.onAppointmentConfirmed(id);
    }
    return { success: true, data: result.appointment };
  }

  async getAvailability(clinicId: string, doctorId: string, date: string) {
    if (!doctorId || !date) {
      throw new BadRequestException('doctorId y date son requeridos');
    }
    const timeZone = await this.getClinicTimezone(clinicId);
    const dateKey = normalizedDateKey(date, timeZone);
    const dayBounds = dayBoundsForDateKey(dateKey, timeZone);
    const holidayRange = calendarDateRange(dateKey);

    const [schedules, booked, holidays] = await Promise.all([
      this.prisma.doctorSchedule.findMany({
        where: { doctorId, isActive: true },
      }),
      this.prisma.appointment.findMany({
        where: {
          doctorId,
          clinicId,
          dateTime: { gte: dayBounds.start, lt: dayBounds.end },
          status: { not: AppointmentStatus.CANCELLED },
          NOT: {
            status: AppointmentStatus.SCHEDULED,
            bookedOnline: true,
          },
        },
        select: { id: true, dateTime: true, duration: true },
      }),
      this.prisma.holiday.findMany({
        where: {
          date: { gte: holidayRange.start, lt: holidayRange.end },
          OR: [{ clinicId: null }, { clinicId }],
        },
      }),
    ]);

    const dayOfWeek = dayBounds.dayOfWeek;
    const daySchedules = schedules.filter((s) => s.dayOfWeek === dayOfWeek);
    const isHoliday = holidays.length > 0;

    return {
      success: true,
      data: {
        date: dateKey,
        isHoliday,
        doctorId,
        schedules: daySchedules,
        bookedAppointments: booked,
      },
    };
  }

  async getWaitingList(clinicId: string, user?: AuthUser) {
    const now = new Date();
    const queueDate = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
    );

    const data = await this.prisma.queueEntry.findMany({
      where: {
        clinicId,
        queueDate,
        status: { in: [QueueStatus.WAITING, QueueStatus.IN_CONSULTATION] },
        appointment: {
          clinicId,
          ...(user?.role === 'DOCTOR' && { doctorId: user.id }),
        },
      },
      include: {
        appointment: {
          include: {
            patient: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                dni: true,
                phone: true,
                email: true,
                birthDate: true,
              },
            },
            specialty: true,
            doctor: { select: { firstName: true, lastName: true } },
          },
        },
      },
      orderBy: { checkedInAt: 'asc' },
    });
    return { success: true, data };
  }

  async getToday(clinicId: string, user?: AuthUser) {
    const timeZone = await this.getClinicTimezone(clinicId);
    const today = zonedDayBounds(new Date(), timeZone);

    const data = await this.prisma.appointment.findMany({
      where: {
        clinicId,
        ...(user?.role === 'DOCTOR' && { doctorId: user.id }),
        dateTime: { gte: today.start, lt: today.end },
      },
      include: {
        patient: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            dni: true,
            phone: true,
            email: true,
            birthDate: true,
          },
        },
        doctor: { select: { firstName: true, lastName: true } },
        specialty: true,
        queueEntry: true,
      },
      orderBy: { dateTime: 'asc' },
    });

    const summary = {
      total: data.length,
      scheduled: data.filter((a) => a.status === AppointmentStatus.SCHEDULED).length,
      confirmed: data.filter((a) => a.status === AppointmentStatus.CONFIRMED).length,
      checkedIn: data.filter((a) => a.status === AppointmentStatus.CHECKED_IN).length,
      inProgress: data.filter((a) => a.status === AppointmentStatus.IN_PROGRESS).length,
      completed: data.filter((a) => a.status === AppointmentStatus.COMPLETED).length,
      cancelled: data.filter((a) => a.status === AppointmentStatus.CANCELLED).length,
      noShow: data.filter((a) => a.status === AppointmentStatus.NO_SHOW).length,
    };

    return { success: true, data, summary };
  }

  async byDoctor(clinicId: string, doctorId: string, user?: AuthUser) {
    if (user?.role === 'DOCTOR' && doctorId !== user.id) {
      throw new ForbiddenException('No tienes acceso a las citas de otro médico');
    }
    const data = await this.prisma.appointment.findMany({
      where: { doctorId, clinicId },
      include: {
        patient: { select: { firstName: true, lastName: true, dni: true } },
        specialty: true,
      },
      orderBy: { dateTime: 'desc' },
      take: 100,
    });
    return { success: true, data };
  }

  private canOverbook(user?: AuthUser): boolean {
    return user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  }

  private async getClinicTimezone(clinicId: string) {
    const clinic = await this.prisma.clinic.findFirst({
      where: { id: clinicId },
      select: { timezone: true },
    });
    return clinic?.timezone || 'America/La_Paz';
  }

  private async checkSlotAvailability(
    clinicId: string,
    doctorId: string,
    dateTime: string,
    duration: number,
    roomId?: string,
    excludeAppointmentId?: string,
    allowOverbook = false,
    db: SlotDb = this.prisma,
  ) {
    const start = new Date(dateTime);
    if (Number.isNaN(start.getTime())) {
      throw new BadRequestException('Fecha/hora de la cita inválida');
    }

    const end = new Date(start.getTime() + duration * 60_000);
    const timeZone = await this.getClinicTimezone(clinicId);
    const zoned = zonedDayBounds(start, timeZone);
    const dayStart = zoned.start;
    const dayEnd = zoned.end;
    const holidayRange = calendarDateRange(zoned.dateKey);

    // Horario y feriados: un ADMIN/SUPER_ADMIN puede forzar un sobrecupo,
    // pero el consultorio sigue protegido contra doble ocupación.
    if (!allowOverbook) {
      const [schedules, holidays] = await Promise.all([
        db.doctorSchedule.findMany({
          where: { doctorId, isActive: true },
        }),
        db.holiday.findMany({
          where: {
            date: { gte: holidayRange.start, lt: holidayRange.end },
            OR: [{ clinicId: null }, { clinicId }],
          },
          select: { id: true },
        }),
      ]);

      if (holidays.length > 0) {
        throw new ConflictException(
          'La fecha seleccionada es feriado y no admite citas',
        );
      }

      const dayOfWeek = zoned.dayOfWeek;
      const time = zoned.time;
      const withinSchedule = schedules.some(
        (schedule) =>
          schedule.dayOfWeek === dayOfWeek &&
          time >= schedule.startTime &&
          time < schedule.endTime,
      );

      if (!withinSchedule) {
        throw new ConflictException(
          'El médico no tiene horario disponible en ese día/hora',
        );
      }
    }

    const baseWhere = {
      clinicId,
      status: {
        notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW],
      },
      NOT: {
        status: AppointmentStatus.SCHEDULED,
        bookedOnline: true,
      },
      dateTime: { gte: dayStart, lt: dayEnd },
      ...(excludeAppointmentId && { id: { not: excludeAppointmentId } }),
    };

    const [doctorAppointments, roomAppointments] = await Promise.all([
      allowOverbook
        ? Promise.resolve([])
        : db.appointment.findMany({
            where: { ...baseWhere, doctorId },
            select: { id: true, dateTime: true, duration: true },
          }),
      roomId
        ? db.appointment.findMany({
            where: { ...baseWhere, roomId },
            select: { id: true, dateTime: true, duration: true },
          })
        : Promise.resolve([]),
    ]);

    const overlaps = (appointment: {
      dateTime: Date;
      duration: number;
    }): boolean => {
      const appointmentEnd = new Date(
        appointment.dateTime.getTime() + appointment.duration * 60_000,
      );
      return start < appointmentEnd && end > appointment.dateTime;
    };

    if (!allowOverbook && doctorAppointments.some(overlaps)) {
      throw new ConflictException(
        'El médico ya tiene una cita en ese horario',
      );
    }

    if (roomAppointments.some(overlaps)) {
      throw new ConflictException(
        'El consultorio ya está ocupado en ese horario',
      );
    }
  }
}
