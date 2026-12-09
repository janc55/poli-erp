import type { Prisma } from '@poli-erp/database';
import { DocumentSequenceType } from '@poli-erp/database';
import { DocumentSequenceService } from './document-sequence.service';

const mockTx = {
  $executeRaw: jest.fn().mockResolvedValue(1),
  documentSequence: {
    upsert: jest.fn(),
  },
};

describe('DocumentSequenceService', () => {
  const service = new DocumentSequenceService();
  const year = new Date().getFullYear();

  beforeEach(() => {
    jest.clearAllMocks();
    mockTx.documentSequence.upsert
      .mockResolvedValueOnce({ lastNumber: 1 })
      .mockResolvedValueOnce({ lastNumber: 2 });
  });

  it('genera correlativos con el formato del documento', async () => {
    const os = await service.nextNumber(
      mockTx as unknown as Prisma.TransactionClient,
      'clinic-1',
      DocumentSequenceType.SERVICE_ORDER,
      'OS',
    );
    const receipt = await service.nextNumber(
      mockTx as unknown as Prisma.TransactionClient,
      'clinic-1',
      DocumentSequenceType.RECEIPT,
      'REC',
    );

    expect(os).toBe(`OS-${year}-000001`);
    expect(receipt).toBe(`REC-${year}-000002`);
  });

  it('hace upsert atómico por clínica, tipo y año', async () => {
    await service.nextNumber(
      mockTx as unknown as Prisma.TransactionClient,
      'clinic-1',
      DocumentSequenceType.CASH_VOUCHER,
      'VAL',
    );

    expect(mockTx.$executeRaw).toHaveBeenCalled();
    expect(mockTx.documentSequence.upsert).toHaveBeenCalledWith({
      where: {
        clinicId_type_year: {
          clinicId: 'clinic-1',
          type: DocumentSequenceType.CASH_VOUCHER,
          year,
        },
      },
      create: {
        clinicId: 'clinic-1',
        type: DocumentSequenceType.CASH_VOUCHER,
        year,
        prefix: 'VAL',
        lastNumber: 1,
      },
      update: {
        prefix: 'VAL',
        lastNumber: { increment: 1 },
      },
    });
  });
});
