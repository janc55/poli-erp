import { ClinicService } from './clinic.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';

const clinic = {
  id: 'clinic-1',
  name: 'Policonsultorio UNIOR',
  code: 'UNIOR-MAIN',
  legalName: 'Policonsultorio UNIOR S.R.L.',
  nit: '123456789',
  address: 'Av. Principal',
  city: 'La Paz',
  province: 'Murillo',
  phone: '77777777',
  email: 'info@unior.local',
  currency: 'BOB',
  currencySymbol: 'Bs.',
  locale: 'es-BO',
  timezone: 'America/La_Paz',
  nonFiscalFooter: 'DOCUMENTO DE CONTROL INTERNO',
  logoUrl: null,
};

const mockPrisma = {
  clinic: {
    findUnique: jest.fn().mockResolvedValue(clinic),
    update: jest.fn().mockResolvedValue({ ...clinic, currency: 'BOB' }),
  },
};

const mockAudit = {
  log: jest.fn().mockResolvedValue(undefined),
};

describe('ClinicService', () => {
  let service: ClinicService;

  beforeEach(() => {
    service = new ClinicService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
    );
    jest.clearAllMocks();
    mockPrisma.clinic.findUnique.mockResolvedValue(clinic);
    mockPrisma.clinic.update.mockResolvedValue({ ...clinic, currency: 'BOB' });
  });

  it('devuelve la configuración de la clínica', async () => {
    const result = await service.getSettings('clinic-1');
    expect(result.data.currency).toBe('BOB');
    expect(result.data.nonFiscalFooter).toContain('CONTROL INTERNO');
  });

  it('actualiza y audita la configuración', async () => {
    const result = await service.updateSettings('clinic-1', 'user-1', {
      currency: 'BOB',
      currencySymbol: 'Bs.',
    });

    expect(mockPrisma.clinic.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'clinic-1' },
        data: { currency: 'BOB', currencySymbol: 'Bs.' },
      }),
    );
    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        entity: 'Clinic',
        entityId: 'clinic-1',
      }),
    );
    expect(result.success).toBe(true);
  });
});
