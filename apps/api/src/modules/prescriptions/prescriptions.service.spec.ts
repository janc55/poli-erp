import { PrescriptionsService } from './prescriptions.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';

const mockPrisma = {
  prescription: {
    findMany: jest.fn().mockResolvedValue([]),
  },
};

const mockAudit = {
  log: jest.fn().mockResolvedValue(undefined),
};

describe('PrescriptionsService', () => {
  let service: PrescriptionsService;

  beforeEach(() => {
    service = new PrescriptionsService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
    );
    jest.clearAllMocks();
  });

  it('filtra recetas por clinicId del historial clínico', async () => {
    await service.findByPatient('clinic-1', 'p-1');

    expect(mockPrisma.prescription.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { patientId: 'p-1', medicalRecord: { clinicId: 'clinic-1' } },
      }),
    );
  });
});
