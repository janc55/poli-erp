import { BadRequestException, ConflictException } from '@nestjs/common';
import { AppointmentsService } from './appointments.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { QueueGateway } from '../queue/queue.gateway';
import { AuditService } from '../../shared/audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { AuthUser } from '../../shared/decorators/current-user.decorator';

// 10:00 en America/La_Paz (UTC-4) expresado en UTC para no depender de la zona
// horaria del runner de CI.
const appointmentDate = '2026-12-09T14:00:00.000Z';
const dayOfWeek = new Date(appointmentDate).getUTCDay();

const mockPrisma = {
  clinic: {
    findFirst: jest.fn().mockResolvedValue({ timezone: 'America/La_Paz' }),
  },
  appointment: {
    findMany: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn(),
    create: jest.fn().mockResolvedValue({ id: 'appointment-1' }),
    update: jest.fn().mockResolvedValue({
      id: 'appointment-1',
      status: 'CHECKED_IN',
    }),
  },
  queueEntry: {
    findFirst: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue({ id: 'queue-1', turnNumber: 1 }),
  },
  doctorSchedule: {
    findMany: jest.fn().mockResolvedValue([
      { dayOfWeek, startTime: '08:00', endTime: '18:00' },
    ]),
  },
  holiday: {
    findMany: jest.fn().mockResolvedValue([]),
  },
  $transaction: jest.fn(),
};

const mockGateway = {
  emitQueueUpdate: jest.fn(),
};

const mockAudit = {
  log: jest.fn().mockResolvedValue(undefined),
};

const mockNotifications = {
  onAppointmentCreated: jest.fn().mockResolvedValue(undefined),
  onAppointmentConfirmed: jest.fn().mockResolvedValue(undefined),
  onAppointmentRescheduled: jest.fn().mockResolvedValue(undefined),
  onAppointmentCancelled: jest.fn().mockResolvedValue(undefined),
};

const receptionUser: AuthUser = {
  id: 'user-1',
  email: 'reception@unior.test',
  role: 'RECEPTION',
  clinicId: 'clinic-1',
};

const adminUser: AuthUser = {
  ...receptionUser,
  role: 'ADMIN',
};

const dto = {
  patientId: 'patient-1',
  doctorId: 'doctor-1',
  specialtyId: 'specialty-1',
  dateTime: appointmentDate,
  duration: 30,
};

describe('AppointmentsService.checkSlotAvailability', () => {
  let service: AppointmentsService;

  beforeEach(() => {
    service = new AppointmentsService(
      mockPrisma as unknown as PrismaService,
      mockGateway as unknown as QueueGateway,
      mockAudit as unknown as AuditService,
      mockNotifications as unknown as NotificationsService,
    );
    jest.clearAllMocks();

    mockPrisma.doctorSchedule.findMany.mockResolvedValue([
      { dayOfWeek, startTime: '08:00', endTime: '18:00' },
    ]);
    mockPrisma.holiday.findMany.mockResolvedValue([]);
    mockPrisma.appointment.findMany.mockResolvedValue([]);
    mockPrisma.appointment.create.mockResolvedValue({ id: 'appointment-1' });
    mockPrisma.appointment.findFirst.mockResolvedValue({
      id: 'appointment-1',
      clinicId: 'clinic-1',
      specialtyId: 'specialty-1',
      queueEntry: null,
    });
    mockPrisma.queueEntry.findFirst.mockResolvedValue(null);
    mockPrisma.queueEntry.create.mockResolvedValue({
      id: 'queue-1',
      turnNumber: 1,
    });
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma),
    );
  });

  it('crea una cita dentro de horario y sin solapamiento', async () => {
    const result = await service.create(
      'clinic-1',
      'user-1',
      dto,
      receptionUser,
    );

    expect(result.success).toBe(true);
    expect(mockPrisma.appointment.create).toHaveBeenCalled();
  });

  it('rechaza una cita que solapa con otra existente', async () => {
    mockPrisma.appointment.findMany.mockResolvedValueOnce([
      {
        id: 'existing',
        dateTime: new Date('2026-12-09T13:45:00.000Z'),
        duration: 30,
      },
    ]);

    await expect(
      service.create('clinic-1', 'user-1', dto, receptionUser),
    ).rejects.toThrow(ConflictException);
    expect(mockPrisma.appointment.create).not.toHaveBeenCalled();
  });

  it('rechaza citas en feriado', async () => {
    mockPrisma.holiday.findMany.mockResolvedValueOnce([{ id: 'holiday-1' }]);

    await expect(
      service.create('clinic-1', 'user-1', dto, receptionUser),
    ).rejects.toThrow(ConflictException);
  });

  it('rechaza citas fuera del horario del médico', async () => {
    mockPrisma.doctorSchedule.findMany.mockResolvedValueOnce([]);

    await expect(
      service.create('clinic-1', 'user-1', dto, receptionUser),
    ).rejects.toThrow(ConflictException);
  });

  it('permite sobrecupo a ADMIN aunque no haya horario', async () => {
    mockPrisma.doctorSchedule.findMany.mockResolvedValueOnce([]);
    mockPrisma.appointment.findMany.mockResolvedValueOnce([
      {
        id: 'existing',
        dateTime: new Date('2026-12-09T13:45:00.000Z'),
        duration: 30,
      },
    ]);

    const result = await service.create(
      'clinic-1',
      'admin-1',
      dto,
      adminUser,
    );

    expect(result.success).toBe(true);
  });
});

describe('AppointmentsService.checkIn', () => {
  let service: AppointmentsService;

  beforeEach(() => {
    service = new AppointmentsService(
      mockPrisma as unknown as PrismaService,
      mockGateway as unknown as QueueGateway,
      mockAudit as unknown as AuditService,
      mockNotifications as unknown as NotificationsService,
    );
    jest.clearAllMocks();

    mockPrisma.appointment.findFirst.mockResolvedValue({
      id: 'appointment-1',
      clinicId: 'clinic-1',
      specialtyId: 'specialty-1',
      queueEntry: null,
    });
    mockPrisma.queueEntry.findFirst.mockResolvedValue(null);
    mockPrisma.queueEntry.create.mockResolvedValue({
      id: 'queue-1',
      turnNumber: 1,
    });
    mockPrisma.appointment.update.mockResolvedValue({
      id: 'appointment-1',
      status: 'CHECKED_IN',
    });
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma),
    );
    mockAudit.log.mockResolvedValue(undefined);
    mockGateway.emitQueueUpdate.mockReturnValue(undefined);
  });

  it('crea el turno con clinicId y queueDate del día', async () => {
    const result = await service.checkIn(
      'clinic-1',
      'appointment-1',
      'user-1',
    );

    expect(result.success).toBe(true);
    expect(mockPrisma.queueEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        appointmentId: 'appointment-1',
        clinicId: 'clinic-1',
        specialtyId: 'specialty-1',
        queueDate: expect.any(Date),
        turnNumber: 1,
      }),
    });
    expect(mockAudit.log).toHaveBeenCalled();
  });

  it('rechaza un segundo check-in', async () => {
    mockPrisma.appointment.findFirst.mockResolvedValueOnce({
      id: 'appointment-1',
      clinicId: 'clinic-1',
      specialtyId: 'specialty-1',
      queueEntry: { id: 'queue-existing' },
    });

    await expect(
      service.checkIn('clinic-1', 'appointment-1', 'user-1'),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.queueEntry.create).not.toHaveBeenCalled();
  });
});
