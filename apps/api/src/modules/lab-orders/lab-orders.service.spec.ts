import { BadRequestException, NotFoundException } from '@nestjs/common';
import { LabOrdersService } from './lab-orders.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';

const mockPrisma = {
  labOrder: {
    findFirst: jest.fn(),
    update: jest.fn(),
  },
  labOrderItem: {
    findFirst: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockAudit = {
  log: jest.fn().mockResolvedValue(undefined),
};

describe('LabOrdersService.recordResults', () => {
  let service: LabOrdersService;

  beforeEach(() => {
    service = new LabOrdersService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
    );

    mockPrisma.labOrder.findFirst.mockResolvedValue({
      id: 'lab-1',
      items: [{ id: 'item-1', examTypeId: 'exam-1' }],
    });
    mockPrisma.labOrderItem.findFirst.mockResolvedValue({
      id: 'item-1',
      labOrderId: 'lab-1',
      examTypeId: 'exam-1',
    });
    mockPrisma.labOrderItem.update.mockResolvedValue({});
    mockPrisma.labOrderItem.findMany.mockResolvedValue([
      { completedAt: new Date() },
    ]);
    mockPrisma.labOrder.update.mockResolvedValue({
      id: 'lab-1',
      status: 'COMPLETED',
    });
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma),
    );
    jest.clearAllMocks();
  });

  it('actualiza el ítem correcto usando examTypeId', async () => {
    const result = await service.recordResults('clinic-1', 'user-1', 'lab-1', {
      items: [{ examTypeId: 'exam-1', result: { value: 10 } }],
    });

    expect(mockPrisma.labOrderItem.findFirst).toHaveBeenCalledWith({
      where: { labOrderId: 'lab-1', examTypeId: 'exam-1' },
    });
    expect(mockPrisma.labOrderItem.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'item-1' } }),
    );
    expect(mockPrisma.labOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'lab-1' },
        data: { status: 'COMPLETED' },
      }),
    );
    expect(result.data.status).toBe('COMPLETED');
  });

  it('acepta labOrderItemId explícito', async () => {
    await service.recordResults('clinic-1', 'user-1', 'lab-1', {
      items: [{ labOrderItemId: 'item-1', result: { value: 12 } }],
    });

    expect(mockPrisma.labOrderItem.findFirst).toHaveBeenCalledWith({
      where: { id: 'item-1', labOrderId: 'lab-1' },
    });
  });

  it('rechaza ítems que no pertenecen a la orden', async () => {
    mockPrisma.labOrderItem.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.recordResults('clinic-1', 'user-1', 'lab-1', {
        items: [{ examTypeId: 'exam-other', result: { value: 1 } }],
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('exige labOrderItemId o examTypeId', async () => {
    await expect(
      service.recordResults('clinic-1', 'user-1', 'lab-1', {
        items: [{ result: { value: 1 } }],
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
