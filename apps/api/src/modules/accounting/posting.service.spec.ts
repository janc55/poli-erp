import { AccountingEventCode, JournalSourceType, Prisma } from '@poli-erp/database';
import { ConfigService } from '@nestjs/config';
import { AccountingPostingService } from './posting.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';

const tx = {
  journalEntry: {
    findFirst: jest.fn(),
    create: jest.fn(),
  },
  accountingMapping: { findUnique: jest.fn() },
  account: { findMany: jest.fn() },
  fiscalPeriod: { findFirst: jest.fn() },
};

const mockAudit = { log: jest.fn().mockResolvedValue(undefined) };
const mockSequences = {
  nextNumber: jest.fn().mockResolvedValue('CI-2026-000001'),
};
const mockConfig = {
  get: jest.fn((key: string, fallback?: string) =>
    key === 'NODE_ENV' ? 'test' : fallback,
  ),
};

describe('AccountingPostingService', () => {
  let service: AccountingPostingService;

  beforeEach(() => {
    service = new AccountingPostingService(
      mockAudit as unknown as AuditService,
      mockSequences as unknown as DocumentSequenceService,
      mockConfig as unknown as ConfigService,
    );
    jest.clearAllMocks();
    mockConfig.get.mockImplementation((key: string, fallback?: string) =>
      key === 'NODE_ENV' ? 'test' : fallback,
    );
    tx.journalEntry.findFirst.mockResolvedValue(null);
    tx.journalEntry.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'entry-1',
        ...data,
      }),
    );
    tx.fiscalPeriod.findFirst.mockResolvedValue({
      id: 'period-1',
      name: '2026-12',
      status: 'OPEN',
    });
    tx.account.findMany.mockResolvedValue([
      {
        id: 'debit-1',
        code: '1.1.01.001',
        allowMovements: true,
        isActive: true,
      },
      {
        id: 'credit-1',
        code: '4.1.01.001',
        allowMovements: true,
        isActive: true,
      },
    ]);
  });

  it('crea el asiento desde el mapeo por evento', async () => {
    tx.accountingMapping.findUnique.mockResolvedValue({
      debitAccountId: 'debit-1',
      creditAccountId: 'credit-1',
      isActive: true,
    });

    const entry = await service.postAutomaticEntry(
      tx as never,
      'clinic-1',
      'user-1',
      AccountingEventCode.RECEIPT_CASH,
      {
        description: 'Cobro en efectivo',
        sourceType: JournalSourceType.PAYMENT_RECEIPT,
        sourceId: 'receipt-1',
        amount: new Prisma.Decimal(150),
      },
    );

    expect(entry?.id).toBe('entry-1');
    const data = tx.journalEntry.create.mock.calls[0][0].data;
    expect(data.totalDebit.toString()).toBe('150');
    expect(data.totalCredit.toString()).toBe('150');
    expect(data.category).toBe('INCOME');
    expect(data.status).toBe('POSTED');
    expect(data.lines.create).toHaveLength(2);
    expect(mockSequences.nextNumber).toHaveBeenCalledWith(
      tx,
      'clinic-1',
      'JOURNAL_INCOME',
      'CI',
    );
  });

  it('es idempotente por tipo y origen', async () => {
    tx.journalEntry.findFirst.mockResolvedValueOnce({
      id: 'existing-entry',
      entryNumber: 'CI-2026-000001',
      lines: [],
    });

    const entry = await service.postAutomaticEntry(
      tx as never,
      'clinic-1',
      'user-1',
      AccountingEventCode.RECEIPT_CASH,
      {
        description: 'Reintento',
        sourceType: JournalSourceType.PAYMENT_RECEIPT,
        sourceId: 'receipt-1',
        amount: new Prisma.Decimal(150),
      },
    );

    expect(entry?.id).toBe('existing-entry');
    expect(tx.journalEntry.create).not.toHaveBeenCalled();
    expect(tx.accountingMapping.findUnique).not.toHaveBeenCalled();
  });

  it('omite el asiento en desarrollo si no existe mapeo activo', async () => {
    tx.accountingMapping.findUnique.mockResolvedValue(null);

    const entry = await service.postAutomaticEntry(
      tx as never,
      'clinic-1',
      'user-1',
      AccountingEventCode.INVENTORY_PURCHASE,
      {
        description: 'Compra',
        sourceType: JournalSourceType.INVENTORY_MOVEMENT,
        sourceId: 'movement-1',
        amount: new Prisma.Decimal(50),
      },
    );

    expect(entry).toBeNull();
    expect(tx.journalEntry.create).not.toHaveBeenCalled();
  });

  it('bloquea en producción si falta el mapeo', async () => {
    mockConfig.get.mockImplementation((key: string, fallback?: string) =>
      key === 'NODE_ENV' ? 'production' : fallback,
    );
    tx.accountingMapping.findUnique.mockResolvedValue(null);

    await expect(
      service.postAutomaticEntry(
        tx as never,
        'clinic-1',
        'user-1',
        AccountingEventCode.INVENTORY_PURCHASE,
        {
          description: 'Compra',
          sourceType: JournalSourceType.INVENTORY_MOVEMENT,
          sourceId: 'movement-1',
          amount: new Prisma.Decimal(50),
        },
      ),
    ).rejects.toThrow('No existe un mapeo contable');
  });
});
