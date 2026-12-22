import { Test, type TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { PatientsService } from './patients.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';

const mockPatient = {
  id: 'p-1',
  clinicId: 'clinic-1',
  dni: '00112345678',
  firstName: 'Juan',
  lastName: 'Pérez',
  birthDate: new Date('1990-05-15'),
  gender: 'MALE',
  phone: '809-555-0001',
  email: null,
  allergies: null,
  chronicDiseases: null,
  isActive: true,
  notificationPreferences: null,
  patientInsurances: [],
};

const mockPrisma = {
  patient: {
    findFirst: jest.fn().mockResolvedValue(mockPatient),
    findUnique: jest.fn().mockResolvedValue(mockPatient),
    findMany: jest.fn().mockResolvedValue([mockPatient]),
    count: jest.fn().mockResolvedValue(1),
    create: jest.fn().mockResolvedValue(mockPatient),
    update: jest.fn().mockResolvedValue(mockPatient),
  },
};

const mockAudit = {
  log: jest.fn().mockResolvedValue(undefined),
};

describe('PatientsService', () => {
  let service: PatientsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PatientsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<PatientsService>(PatientsService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('returns paginated patients', async () => {
      const result = await service.findAll('clinic-1', { page: 1, limit: 10 });
      expect(result.success).toBe(true);
      expect(result.data).toEqual([mockPatient]);
      expect(result.meta.total).toBe(1);
      expect(mockPrisma.patient.findMany).toHaveBeenCalled();
    });

    it('orders by a whitelisted field', async () => {
      await service.findAll('clinic-1', {
        page: 1,
        limit: 10,
        sortBy: 'firstName',
        sortOrder: 'desc',
      });

      expect(mockPrisma.patient.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { firstName: 'desc' },
        }),
      );
    });

    it('falls back to lastName for non-whitelisted sort fields', async () => {
      await service.findAll('clinic-1', {
        page: 1,
        limit: 10,
        sortBy: 'password',
        sortOrder: 'desc',
      });

      expect(mockPrisma.patient.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { lastName: 'desc' },
        }),
      );
    });
  });

  describe('findOne', () => {
    it('returns patient by id', async () => {
      const result = await service.findOne('clinic-1', 'p-1');
      expect(result.success).toBe(true);
      expect(result.data.id).toBe('p-1');
    });

    it('throws NotFound if not found', async () => {
      mockPrisma.patient.findFirst.mockResolvedValueOnce(null);
      await expect(service.findOne('clinic-1', 'missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('creates a new patient', async () => {
      mockPrisma.patient.findFirst.mockResolvedValueOnce(null);
      const result = await service.create('clinic-1', 'actor-1', {
        dni: '00199999999',
        firstName: 'Ana',
        lastName: 'Gómez',
        birthDate: '1995-03-20',
        gender: 'FEMALE',
        phone: '809-555-1234',
      });
      expect(result.success).toBe(true);
      expect(mockPrisma.patient.create).toHaveBeenCalled();
    });

    it('throws Conflict if DNI already exists', async () => {
      await expect(
        service.create('clinic-1', 'actor-1', {
          dni: '00112345678',
          firstName: 'X',
          lastName: 'Y',
          birthDate: '1990-01-01',
          gender: 'MALE',
          phone: '809-555-0000',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('update', () => {
    it('actualiza datos personales, contacto y campos clínicos', async () => {
      mockPrisma.patient.findFirst.mockResolvedValueOnce(mockPatient);
      const result = await service.update('clinic-1', 'actor-1', 'p-1', {
        dni: '00112345678',
        firstName: 'Juan Carlos',
        lastName: 'Pérez',
        birthDate: '1990-05-15',
        gender: 'MALE',
        phone: '70000001',
        phone2: '70000002',
        email: 'juan@example.com',
        maritalStatus: 'MARRIED',
        bloodType: 'O_POSITIVE',
        address: 'Calle 1',
        city: 'La Paz',
        province: 'Murillo',
        emergencyContactName: 'Ana',
        emergencyContactPhone: '70000003',
        emergencyContactRelation: 'Hermana',
        allergies: 'Penicilina',
        chronicDiseases: 'Hipertensión',
        notes: 'Paciente de control',
      });
      expect(result.success).toBe(true);
      expect(mockPrisma.patient.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'p-1' },
          data: expect.objectContaining({
            firstName: 'Juan Carlos',
            phone2: '70000002',
            emergencyContactRelation: 'Hermana',
            allergies: 'Penicilina',
            birthDate: new Date('1990-05-15'),
          }),
        }),
      );
      expect(mockAudit.log).toHaveBeenCalled();
    });

    it('rechaza cambiar el DNI a uno ya registrado en la sede', async () => {
      mockPrisma.patient.findFirst
        .mockResolvedValueOnce(mockPatient)
        .mockResolvedValueOnce({ id: 'other-patient' });
      await expect(
        service.update('clinic-1', 'actor-1', 'p-1', { dni: '00999999999' }),
      ).rejects.toThrow(ConflictException);
      expect(mockPrisma.patient.update).not.toHaveBeenCalled();
    });
  });

  describe('deactivate', () => {
    it('soft-deletes patient', async () => {
      const result = await service.deactivate('clinic-1', 'actor-1', 'p-1');
      expect(result.success).toBe(true);
      expect(mockPrisma.patient.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'p-1' },
          data: expect.objectContaining({ isActive: false }),
        }),
      );
      expect(mockAudit.log).toHaveBeenCalled();
    });
  });

  describe('exportPatients', () => {
    it('genera un Excel de pacientes y registra auditoría', async () => {
      const result = await service.exportPatients('clinic-1', 'actor-1');
      expect(result.filename).toMatch(/^pacientes-.*\.xlsx$/);
      expect(result.buffer.subarray(0, 2).toString()).toBe('PK');
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'EXPORT',
          entity: 'Patient',
        }),
      );
    });
  });
});
