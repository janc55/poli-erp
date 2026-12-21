import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PublicBookingService } from './public-booking.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Gender } from '@poli-erp/database';

const clinic = {
  id: 'clinic-1',
  name: 'Policonsultorio UNIOR',
  code: 'UNIOR-MAIN',
  timezone: 'America/La_Paz',
};

const doctor = {
  id: 'doctor-1',
  firstName: 'Carlos',
  lastName: 'Mendoza',
};

function createMocks() {
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(1),
    doctorSchedule: { findMany: jest.fn().mockResolvedValue([]) },
    appointment: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(),
    },
    holiday: { findMany: jest.fn().mockResolvedValue([]) },
    patient: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
    },
  };

  const prisma = {
    clinic: { findFirst: jest.fn().mockResolvedValue(clinic) },
    user: { findFirst: jest.fn().mockResolvedValue(doctor) },
    specialty: { findFirst: jest.fn().mockResolvedValue({ id: 'spec-1' }) },
    doctorSpecialty: { findOne: jest.fn(), findFirst: jest.fn().mockResolvedValue({ id: 'link-1' }) },
    doctorSchedule: { findMany: jest.fn().mockResolvedValue([]) },
    appointment: { findMany: jest.fn().mockResolvedValue([]) },
    holiday: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) =>
      callback(tx),
    ),
  };

  const notifications = {
    onAppointmentCreated: jest.fn().mockResolvedValue(undefined),
  };

  return { prisma, tx, notifications };
}

describe('PublicBookingService', () => {
  let service: PublicBookingService;
  let mocks: ReturnType<typeof createMocks>;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    // 10:00 en La Paz (UTC-4) del viernes 18 de diciembre de 2026.
    jest.setSystemTime(new Date('2026-12-18T14:00:00.000Z'));
    mocks = createMocks();
    service = new PublicBookingService(
      mocks.prisma as unknown as PrismaService,
      mocks.notifications as unknown as NotificationsService,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('genera horarios según la agenda y excluye los ya reservados', async () => {
    mocks.prisma.doctorSchedule.findMany.mockResolvedValue([
      {
        startTime: '08:00',
        endTime: '10:00',
        slotMinutes: 30,
        isActive: true,
      },
    ]);
    mocks.prisma.appointment.findMany.mockResolvedValue([
      {
        id: 'appt-1',
        // 08:30 hora de La Paz
        dateTime: new Date('2026-12-21T12:30:00.000Z'),
        duration: 30,
      },
    ]);

    const result = await service.availability({
      doctorId: doctor.id,
      date: '2026-12-21',
    });

    expect(result.data.isHoliday).toBe(false);
    expect(result.data.slots.map((slot) => slot.time)).toEqual([
      '08:00',
      '09:00',
      '09:30',
    ]);
    expect(result.data.slots[0].dateTime).toBe('2026-12-21T12:00:00.000Z');
    expect(result.data.slots[0].duration).toBe(30);
  });

  it('devuelve la disponibilidad vacía cuando la fecha es feriado', async () => {
    mocks.prisma.doctorSchedule.findMany.mockResolvedValue([
      { startTime: '08:00', endTime: '12:00', slotMinutes: 30, isActive: true },
    ]);
    mocks.prisma.holiday.findMany.mockResolvedValue([{ id: 'holiday-1' }]);

    const result = await service.availability({
      doctorId: doctor.id,
      date: '2026-12-25',
    });

    expect(result.data.isHoliday).toBe(true);
    expect(result.data.slots).toEqual([]);
  });

  it('rechaza fechas pasadas o con más de 60 días de anticipación', async () => {
    await expect(
      service.availability({ doctorId: doctor.id, date: '2026-12-17' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.availability({ doctorId: doctor.id, date: '2027-02-17' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza médicos inexistentes o inactivos', async () => {
    mocks.prisma.user.findFirst.mockResolvedValue(null);

    await expect(
      service.availability({ doctorId: 'doctor-x', date: '2026-12-21' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rechaza la reserva cuando el campo honeypot viene completo', async () => {
    await expect(
      service.book({
        doctorId: doctor.id,
        specialtyId: 'spec-1',
        dateTime: '2026-12-21T12:00:00.000Z',
        dni: '12345678',
        firstName: 'Ana',
        lastName: 'Pérez',
        birthDate: '1990-01-01T12:00:00.000Z',
        gender: Gender.FEMALE,
        phone: '71234567',
        email: 'ana@example.com',
        website: 'https://spam.example.com',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rechaza la reserva si el horario ya no está disponible', async () => {
    mocks.tx.doctorSchedule.findMany.mockResolvedValue([
      { startTime: '08:00', endTime: '09:00', slotMinutes: 30, isActive: true },
    ]);
    mocks.tx.appointment.findMany.mockResolvedValue([
      {
        id: 'appt-1',
        dateTime: new Date('2026-12-21T12:00:00.000Z'),
        duration: 30,
      },
    ]);

    await expect(
      service.book({
        doctorId: doctor.id,
        specialtyId: 'spec-1',
        dateTime: '2026-12-21T12:00:00.000Z',
        dni: '12345678',
        firstName: 'Ana',
        lastName: 'Pérez',
        birthDate: '1990-01-01T12:00:00.000Z',
        gender: Gender.FEMALE,
        phone: '71234567',
        email: 'ana@example.com',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(mocks.tx.appointment.create).not.toHaveBeenCalled();
    expect(mocks.notifications.onAppointmentCreated).not.toHaveBeenCalled();
  });

  it('crea paciente y cita confirmada en línea, y dispara la notificación', async () => {
    const requestedDateTime = '2026-12-21T12:00:00.000Z';
    mocks.tx.doctorSchedule.findMany.mockResolvedValue([
      { startTime: '08:00', endTime: '09:00', slotMinutes: 30, isActive: true },
    ]);
    mocks.tx.patient.create.mockResolvedValue({
      id: 'patient-1',
      firstName: 'Ana',
      lastName: 'Pérez',
    });
    mocks.tx.appointment.create.mockResolvedValue({
      id: 'appointment-1',
      dateTime: new Date(requestedDateTime),
      duration: 30,
      status: 'SCHEDULED',
      doctor: { firstName: 'Carlos', lastName: 'Mendoza' },
      specialty: { name: 'Traumatología' },
      patient: { firstName: 'Ana', lastName: 'Pérez' },
    });

    const result = await service.book({
      doctorId: doctor.id,
      specialtyId: 'spec-1',
      dateTime: requestedDateTime,
      reason: 'Dolor de espalda',
      dni: '12345678',
      firstName: 'Ana',
      lastName: 'Pérez',
      birthDate: '1990-01-01T12:00:00.000Z',
      gender: Gender.FEMALE,
      phone: '71234567',
      email: 'ANA@example.com',
    });

    expect(mocks.prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mocks.tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(mocks.tx.patient.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clinicId: clinic.id,
        dni: '12345678',
        email: 'ana@example.com',
        gender: Gender.FEMALE,
      }),
    });
    expect(mocks.tx.appointment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          patientId: 'patient-1',
          doctorId: doctor.id,
          specialtyId: 'spec-1',
          dateTime: new Date(requestedDateTime),
          duration: 30,
          status: 'SCHEDULED',
          type: 'IN_PERSON',
          reason: 'Dolor de espalda',
          bookedOnline: true,
        }),
      }),
    );
    expect(mocks.notifications.onAppointmentCreated).toHaveBeenCalledWith(
      'appointment-1',
    );
    expect(result.data).toMatchObject({
      id: 'appointment-1',
      doctorName: 'Carlos Mendoza',
      specialtyName: 'Traumatología',
      patientName: 'Ana Pérez',
    });
  });

  it('reutiliza al paciente existente sin actualizar sus datos', async () => {
    const requestedDateTime = '2026-12-21T12:00:00.000Z';
    mocks.tx.doctorSchedule.findMany.mockResolvedValue([
      { startTime: '08:00', endTime: '09:00', slotMinutes: 30, isActive: true },
    ]);
    mocks.tx.patient.findFirst.mockResolvedValue({
      id: 'patient-existing',
      firstName: 'Original',
      lastName: 'Registrado',
      email: 'original@example.com',
      phone: '70000000',
      isActive: true,
      deletedAt: null,
    });
    mocks.tx.appointment.create.mockResolvedValue({
      id: 'appointment-2',
      dateTime: new Date(requestedDateTime),
      duration: 30,
      status: 'CONFIRMED',
      doctor: { firstName: 'Carlos', lastName: 'Mendoza' },
      specialty: { name: 'Traumatología' },
      patient: { firstName: 'Original', lastName: 'Registrado' },
    });

    await service.book({
      doctorId: doctor.id,
      specialtyId: 'spec-1',
      dateTime: requestedDateTime,
      dni: '12345678',
      firstName: 'Nombre Nuevo',
      lastName: 'Apellido Nuevo',
      birthDate: '1995-05-05T12:00:00.000Z',
      gender: Gender.MALE,
      phone: '79999999',
      email: 'nuevo@example.com',
    });

    expect(mocks.tx.patient.create).not.toHaveBeenCalled();
    expect(mocks.tx.appointment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ patientId: 'patient-existing' }),
      }),
    );
    expect(mocks.notifications.onAppointmentCreated).toHaveBeenCalledWith(
      'appointment-2',
    );
  });
});
