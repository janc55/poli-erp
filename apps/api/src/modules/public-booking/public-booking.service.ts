import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AppointmentStatus,
  AppointmentType,
  Prisma,
  Role,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import {
  calendarDateRange,
  dayBoundsForDateKey,
  zonedDateTimeToUtc,
  zonedParts,
} from '../../shared/time/clinic-time';
import {
  PublicClinic,
  resolvePublicClinic,
} from '../../shared/clinic/public-clinic';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CreatePublicBookingDto,
  PublicAvailabilityQueryDto,
} from './dto/public-booking.dto';

type BookingDb = Pick<
  Prisma.TransactionClient,
  'doctorSchedule' | 'appointment' | 'holiday'
>;

interface PublicSlot {
  time: string;
  dateTime: string;
  duration: number;
}

function parseTimeToMinutes(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

function validateDateKey(dateKey: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new BadRequestException('La fecha debe tener el formato YYYY-MM-DD');
  }
  const [year, month, day] = dateKey.split('-').map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new BadRequestException('Fecha inválida');
  }
}

@Injectable()
export class PublicBookingService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
  ) {}

  async specialties() {
    const clinic = await resolvePublicClinic(this.prisma);
    const data = await this.prisma.specialty.findMany({
      where: {
        clinicId: clinic.id,
        isActive: true,
      },
      include: {
        doctorSpecialties: {
          where: {
            doctor: {
              clinicId: clinic.id,
              role: Role.DOCTOR,
              isActive: true,
              deletedAt: null,
            },
          },
          include: {
            doctor: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                profile: { select: { title: true, biography: true } },
              },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return {
      success: true,
      data: data
        .filter((specialty) => specialty.doctorSpecialties.length > 0)
        .map((specialty) => ({
          id: specialty.id,
          code: specialty.code,
          name: specialty.name,
          description: specialty.description,
          doctors: specialty.doctorSpecialties.map(({ doctor }) => ({
            id: doctor.id,
            firstName: doctor.firstName,
            lastName: doctor.lastName,
            title: doctor.profile?.title ?? null,
            biography: doctor.profile?.biography ?? null,
          })),
        })),
    };
  }

  async doctors(specialtyId?: string) {
    const clinic = await resolvePublicClinic(this.prisma);
    const data = await this.prisma.user.findMany({
      where: {
        clinicId: clinic.id,
        role: Role.DOCTOR,
        isActive: true,
        deletedAt: null,
        ...(specialtyId
          ? {
              doctorSpecialties: {
                some: {
                  specialtyId,
                  specialty: { clinicId: clinic.id, isActive: true },
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        profile: { select: { title: true, biography: true } },
        doctorSpecialties: {
          where: { specialty: { clinicId: clinic.id, isActive: true } },
          select: {
            specialty: { select: { id: true, code: true, name: true } },
          },
        },
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
    return {
      success: true,
      data: data.map((doctor) => ({
        id: doctor.id,
        firstName: doctor.firstName,
        lastName: doctor.lastName,
        title: doctor.profile?.title ?? null,
        biography: doctor.profile?.biography ?? null,
        specialties: doctor.doctorSpecialties.map(({ specialty }) => specialty),
      })),
    };
  }

  private async assertPublicDoctor(
    clinicId: string,
    doctorId: string,
    specialtyId?: string,
  ) {
    const doctor = await this.prisma.user.findFirst({
      where: {
        id: doctorId,
        clinicId,
        role: Role.DOCTOR,
        isActive: true,
        deletedAt: null,
      },
      select: { id: true, firstName: true, lastName: true },
    });
    if (!doctor) {
      throw new NotFoundException('Médico no disponible');
    }
    if (specialtyId) {
      const [specialty, link] = await Promise.all([
        this.prisma.specialty.findFirst({
          where: { id: specialtyId, clinicId, isActive: true },
          select: { id: true },
        }),
        this.prisma.doctorSpecialty.findFirst({
          where: { doctorId: doctor.id, specialtyId },
          select: { id: true },
        }),
      ]);
      if (!specialty || !link) {
        throw new BadRequestException(
          'El médico no atiende la especialidad seleccionada',
        );
      }
    }
    return doctor;
  }

  private async buildAvailability(
    db: BookingDb,
    clinic: PublicClinic,
    doctorId: string,
    dateKey: string,
    now = new Date(),
  ): Promise<{ isHoliday: boolean; slots: PublicSlot[] }> {
    validateDateKey(dateKey);
    const todayKey = zonedParts(now, clinic.timezone).dateKey;
    const todayUtc = Date.parse(`${todayKey}T00:00:00.000Z`);
    const targetUtc = Date.parse(`${dateKey}T00:00:00.000Z`);
    const diffDays = Math.round((targetUtc - todayUtc) / 86_400_000);
    if (diffDays < 0 || diffDays > 60) {
      throw new BadRequestException(
        'La fecha debe estar entre hoy y los próximos 60 días',
      );
    }

    const dayBounds = dayBoundsForDateKey(dateKey, clinic.timezone);
    const holidayRange = calendarDateRange(dateKey);
    const [schedules, booked, holidays] = await Promise.all([
      db.doctorSchedule.findMany({
        where: {
          doctorId,
          isActive: true,
          dayOfWeek: dayBounds.dayOfWeek,
        },
        orderBy: { startTime: 'asc' },
      }),
      db.appointment.findMany({
        where: {
          clinicId: clinic.id,
          doctorId,
          dateTime: { gte: dayBounds.start, lt: dayBounds.end },
          status: { not: AppointmentStatus.CANCELLED },
          NOT: {
            status: AppointmentStatus.SCHEDULED,
            bookedOnline: true,
          },
        },
        select: { id: true, dateTime: true, duration: true },
      }),
      db.holiday.findMany({
        where: {
          date: { gte: holidayRange.start, lt: holidayRange.end },
          OR: [{ clinicId: null }, { clinicId: clinic.id }],
        },
        select: { id: true },
      }),
    ]);

    if (holidays.length > 0) {
      return { isHoliday: true, slots: [] };
    }

    const [year, month, day] = dateKey.split('-').map(Number);
    const slots = new Map<string, PublicSlot>();
    for (const schedule of schedules) {
      const start = parseTimeToMinutes(schedule.startTime);
      const end = parseTimeToMinutes(schedule.endTime);
      const duration =
        Number.isInteger(schedule.slotMinutes) && schedule.slotMinutes > 0
          ? schedule.slotMinutes
          : 30;
      if (start === null || end === null || end <= start) continue;

      for (let minute = start; minute + duration <= end; minute += duration) {
        const slotStart = zonedDateTimeToUtc(
          year,
          month,
          day,
          Math.floor(minute / 60),
          minute % 60,
          clinic.timezone,
        );
        if (slotStart.getTime() <= now.getTime()) continue;
        const slotEnd = new Date(slotStart.getTime() + duration * 60_000);
        const overlaps = booked.some((appointment) => {
          const bookedStart = appointment.dateTime.getTime();
          const bookedEnd = bookedStart + (appointment.duration || 30) * 60_000;
          return (
            slotStart.getTime() < bookedEnd && slotEnd.getTime() > bookedStart
          );
        });
        if (overlaps) continue;
        const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(
          minute % 60,
        ).padStart(2, '0')}`;
        slots.set(slotStart.toISOString(), {
          time,
          dateTime: slotStart.toISOString(),
          duration,
        });
      }
    }

    return {
      isHoliday: false,
      slots: Array.from(slots.values()).sort((a, b) =>
        a.dateTime.localeCompare(b.dateTime),
      ),
    };
  }

  async availability(query: PublicAvailabilityQueryDto) {
    const clinic = await resolvePublicClinic(this.prisma);
    await this.assertPublicDoctor(clinic.id, query.doctorId);
    const result = await this.buildAvailability(
      this.prisma,
      clinic,
      query.doctorId,
      query.date,
    );
    return {
      success: true,
      data: {
        date: query.date,
        doctorId: query.doctorId,
        isHoliday: result.isHoliday,
        slots: result.slots,
      },
    };
  }

  async book(dto: CreatePublicBookingDto) {
    if (dto.website?.trim()) {
      throw new BadRequestException('Solicitud inválida');
    }
    const clinic = await resolvePublicClinic(this.prisma);
    const doctor = await this.assertPublicDoctor(
      clinic.id,
      dto.doctorId,
      dto.specialtyId,
    );

    const requestedDate = new Date(dto.dateTime);
    if (Number.isNaN(requestedDate.getTime())) {
      throw new BadRequestException('Fecha y hora inválidas');
    }
    const dateKey = zonedParts(requestedDate, clinic.timezone).dateKey;
    const birthDate = new Date(dto.birthDate);
    if (Number.isNaN(birthDate.getTime()) || birthDate > new Date()) {
      throw new BadRequestException('Fecha de nacimiento inválida');
    }
    const email = dto.email.trim().toLowerCase();
    const dni = dto.dni.trim();
    const phone = dto.phone.trim();

    const appointment = await this.prisma.$transaction(async (tx) => {
      const lockKey = `public-booking:${clinic.id}:${dto.doctorId}:${dateKey}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}), 0)`;

      const availability = await this.buildAvailability(
        tx,
        clinic,
        dto.doctorId,
        dateKey,
        new Date(),
      );
      const slot = availability.slots.find(
        (item) =>
          new Date(item.dateTime).getTime() === requestedDate.getTime(),
      );
      if (!slot) {
        throw new ConflictException(
          'El horario seleccionado ya no está disponible. Elige otro horario.',
        );
      }

      let patient = await tx.patient.findFirst({
        where: { clinicId: clinic.id, dni },
      });
      if (patient) {
        if (!patient.isActive || patient.deletedAt) {
          throw new BadRequestException(
            'El paciente está inactivo. Comunícate con recepción.',
          );
        }
      } else {
        patient = await tx.patient.create({
          data: {
            clinicId: clinic.id,
            dni,
            firstName: dto.firstName.trim(),
            lastName: dto.lastName.trim(),
            birthDate,
            gender: dto.gender,
            phone,
            email,
          },
        });
      }

      const pendingCount = await tx.appointment.count({
        where: {
          clinicId: clinic.id,
          patientId: patient.id,
          status: AppointmentStatus.SCHEDULED,
          bookedOnline: true,
          dateTime: { gte: new Date() },
        },
      });
      if (pendingCount >= 2) {
        throw new BadRequestException(
          'Ya tienes 2 solicitudes de cita pendientes de confirmación. Espera el contacto de recepción o comunícate al 252-71110.',
        );
      }

      const duplicate = await tx.appointment.findFirst({
        where: {
          clinicId: clinic.id,
          patientId: patient.id,
          dateTime: requestedDate,
          status: { not: AppointmentStatus.CANCELLED },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException(
          'Ya tienes una cita o solicitud registrada en ese mismo horario.',
        );
      }

      return tx.appointment.create({
        data: {
          clinicId: clinic.id,
          patientId: patient.id,
          doctorId: dto.doctorId,
          specialtyId: dto.specialtyId,
          dateTime: requestedDate,
          duration: slot.duration,
          status: AppointmentStatus.SCHEDULED,
          type: AppointmentType.IN_PERSON,
          reason: dto.reason?.trim() || 'Solicitud de cita en línea',
          notes: 'Solicitud de cita desde el sitio web; pendiente de confirmación',
          bookedOnline: true,
        },
        include: {
          doctor: { select: { firstName: true, lastName: true } },
          specialty: { select: { name: true } },
          patient: { select: { firstName: true, lastName: true } },
        },
      });
    });

    await this.notifications.onAppointmentCreated(appointment.id);

    return {
      success: true,
      data: {
        id: appointment.id,
        dateTime: appointment.dateTime,
        duration: appointment.duration,
        status: appointment.status,
        requiresConfirmation: true,
        code: appointment.id.slice(0, 8).toUpperCase(),
        doctorName: `${doctor.firstName} ${doctor.lastName}`.trim(),
        specialtyName: appointment.specialty.name,
        patientName:
          `${appointment.patient.firstName} ${appointment.patient.lastName}`.trim(),
      },
    };
  }
}
