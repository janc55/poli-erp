import { NotificationsService } from './notifications.service';
import { PrismaService } from '../../shared/prisma/prisma.service';

const mockPrisma = {
  appointment: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
  },
  notificationMessage: {
    create: jest.fn().mockResolvedValue({}),
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn(),
    updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    update: jest.fn().mockResolvedValue({}),
    deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
  },
};

function buildAppointment(dateTime: Date) {
  return {
    id: 'appointment-1',
    clinicId: 'clinic-1',
    dateTime,
    duration: 30,
    status: 'SCHEDULED',
    clinic: { name: 'Policonsultorio UNIOR', timezone: 'America/La_Paz' },
    patient: {
      id: 'patient-1',
      firstName: 'Ana',
      lastName: 'Pérez',
      email: 'ana@example.com',
      deletedAt: null,
      notificationPreferences: [{ email: true }],
    },
    doctor: { firstName: 'Juan', lastName: 'Pérez' },
    specialty: { name: 'Medicina General' },
    room: null,
  };
}

describe('NotificationsService', () => {
  let service: NotificationsService;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NOTIFICATIONS_DRY_RUN = 'true';
    delete process.env.RESEND_API_KEY;
    service = new NotificationsService(
      mockPrisma as unknown as PrismaService,
    );
  });

  it('encola confirmación y recordatorio para una cita futura', async () => {
    const date = new Date(Date.now() + 2 * 60 * 60 * 1000);
    mockPrisma.appointment.findFirst.mockResolvedValue(buildAppointment(date));

    await service.onAppointmentCreated('appointment-1');

    expect(mockPrisma.notificationMessage.create).toHaveBeenCalledTimes(2);
    const dedupeKeys = mockPrisma.notificationMessage.create.mock.calls.map(
      (call) => call[0].data.dedupeKey,
    );
    expect(dedupeKeys).toContain('appointment:appointment-1:confirmation');
    expect(dedupeKeys.some((key: string) => key.includes(':reminder:'))).toBe(true);
  });

  it('no programa recordatorio si la cita es en menos de una hora', async () => {
    const date = new Date(Date.now() + 30 * 60 * 1000);
    mockPrisma.appointment.findFirst.mockResolvedValue(buildAppointment(date));

    await service.onAppointmentCreated('appointment-1');

    expect(mockPrisma.notificationMessage.create).toHaveBeenCalledTimes(1);
    expect(
      mockPrisma.notificationMessage.create.mock.calls[0][0].data.type,
    ).toBe('CONFIRMATION');
  });

  it('marca como enviado un correo pendiente en modo dry-run', async () => {
    mockPrisma.notificationMessage.findMany.mockResolvedValue([
      { id: 'message-1' },
    ]);
    mockPrisma.notificationMessage.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.notificationMessage.findUnique.mockResolvedValue({
      id: 'message-1',
      type: 'CONFIRMATION',
      attempts: 0,
      maxAttempts: 3,
      recipient: 'ana@example.com',
      subject: 'Cita confirmada',
      bodyHtml: '<p>Hola</p>',
      bodyText: 'Hola',
      scheduledAt: new Date(),
      appointmentId: 'appointment-1',
    });

    await service.processDueMessages();

    expect(mockPrisma.notificationMessage.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'message-1' },
        data: expect.objectContaining({ status: 'SENT' }),
      }),
    );
  });

  it('cancela un recordatorio si la cita fue cancelada', async () => {
    mockPrisma.notificationMessage.findMany.mockResolvedValue([
      { id: 'message-1' },
    ]);
    mockPrisma.notificationMessage.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.notificationMessage.findUnique.mockResolvedValue({
      id: 'message-1',
      type: 'REMINDER',
      attempts: 0,
      maxAttempts: 3,
      recipient: 'ana@example.com',
      subject: 'Recordatorio',
      bodyHtml: '<p>Hola</p>',
      bodyText: 'Hola',
      scheduledAt: new Date(),
      appointmentId: 'appointment-1',
    });
    mockPrisma.appointment.findUnique.mockResolvedValue({
      status: 'CANCELLED',
      dateTime: new Date(),
    });

    await service.processDueMessages();

    expect(mockPrisma.notificationMessage.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: 'CANCELLED' },
      }),
    );
  });
});
