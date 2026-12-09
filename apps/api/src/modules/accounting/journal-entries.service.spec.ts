import { BadRequestException } from '@nestjs/common';
import {
  JournalEntryStatus,
  Prisma,
  VoucherCategory,
} from '@poli-erp/database';
import { JournalEntriesService } from './journal-entries.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';

const mockPrisma = {
  account: { findMany: jest.fn() },
  costCenter: { findMany: jest.fn() },
  fiscalPeriod: { findFirst: jest.fn() },
  journalEntry: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
  },
  $transaction: jest.fn(),
  $executeRaw: jest.fn(),
};

const mockAudit = { log: jest.fn().mockResolvedValue(undefined) };
const mockSequences = {
  nextNumber: jest.fn().mockResolvedValue('CT-2026-000001'),
};

const account = (id: string, code: string, allowMovements = true) => ({
  id,
  code,
  allowMovements,
  isActive: true,
});

const period = {
  id: 'period-1',
  name: '2026-12',
  status: 'OPEN',
};

const lines = [
  {
    id: 'line-1',
    accountId: 'account-1',
    costCenterId: null,
    description: null,
    debit: new Prisma.Decimal(100),
    credit: new Prisma.Decimal(0),
  },
  {
    id: 'line-2',
    accountId: 'account-2',
    costCenterId: null,
    description: null,
    debit: new Prisma.Decimal(0),
    credit: new Prisma.Decimal(100),
  },
];

const baseEntry = {
  id: 'entry-1',
  clinicId: 'clinic-1',
  entryNumber: 'CT-2026-000001',
  status: JournalEntryStatus.DRAFT,
  category: VoucherCategory.TRANSFER,
  entryDate: new Date('2026-12-04T00:00:00Z'),
  reversedEntryId: null,
  sourceType: 'MANUAL',
  sourceId: null,
  lines,
};

describe('JournalEntriesService', () => {
  let service: JournalEntriesService;

  beforeEach(() => {
    service = new JournalEntriesService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
      mockSequences as unknown as DocumentSequenceService,
    );
    jest.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma),
    );
    mockPrisma.account.findMany.mockResolvedValue([
      account('account-1', '1.1.01.001'),
      account('account-2', '4.1.01.001'),
    ]);
    mockPrisma.costCenter.findMany.mockResolvedValue([]);
    mockPrisma.fiscalPeriod.findFirst.mockResolvedValue(period);
    mockPrisma.journalEntry.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'entry-1',
        ...data,
      }),
    );
    mockPrisma.journalEntry.update.mockResolvedValue({
      ...baseEntry,
      status: JournalEntryStatus.REVERSED,
      reversedEntryId: 'entry-2',
    });
  });

  it('rechaza un asiento descuadrado', async () => {
    await expect(
      service.create('clinic-1', 'user-1', {
        category: VoucherCategory.TRANSFER,
        entryDate: '2026-12-04',
        description: 'Descuadrado',
        lines: [
          { accountId: 'account-1', debit: 100 },
          { accountId: 'account-2', credit: 90 },
        ],
      }),
    ).rejects.toThrow('descuadrado');
    expect(mockPrisma.journalEntry.create).not.toHaveBeenCalled();
  });

  it('rechaza líneas con Debe y Haber a la vez', async () => {
    await expect(
      service.create('clinic-1', 'user-1', {
        category: VoucherCategory.TRANSFER,
        entryDate: '2026-12-04',
        description: 'Línea doble',
        lines: [
          { accountId: 'account-1', debit: 100, credit: 100 },
          { accountId: 'account-2', credit: 0 },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rechaza cuentas que no permiten movimientos', async () => {
    mockPrisma.account.findMany.mockResolvedValueOnce([
      account('account-1', '1.1', false),
      account('account-2', '4.1.01.001'),
    ]);

    await expect(
      service.create('clinic-1', 'user-1', {
        category: VoucherCategory.TRANSFER,
        entryDate: '2026-12-04',
        description: 'Cuenta padre',
        lines: [
          { accountId: 'account-1', debit: 100 },
          { accountId: 'account-2', credit: 100 },
        ],
      }),
    ).rejects.toThrow('no permite movimientos');
  });

  it('crea un asiento balanceado con secuencia', async () => {
    const result = await service.create('clinic-1', 'user-1', {
      category: VoucherCategory.TRANSFER,
      entryDate: '2026-12-04',
      description: 'Asiento balanceado',
      lines: [
        { accountId: 'account-1', debit: 100 },
        { accountId: 'account-2', credit: 100 },
      ],
    });

    expect(mockSequences.nextNumber).toHaveBeenCalledWith(
      mockPrisma,
      'clinic-1',
      'JOURNAL_TRANSFER',
      'CT',
    );
    const data = mockPrisma.journalEntry.create.mock.calls[0][0].data;
    expect(data.totalDebit.toString()).toBe('100');
    expect(data.totalCredit.toString()).toBe('100');
    expect(data.status).toBe(JournalEntryStatus.DRAFT);
    expect(result.success).toBe(true);
  });

  it('no contabiliza si el período está cerrado', async () => {
    mockPrisma.journalEntry.findFirst.mockResolvedValueOnce(baseEntry);
    mockPrisma.fiscalPeriod.findFirst.mockResolvedValueOnce({
      ...period,
      status: 'CLOSED',
    });

    await expect(
      service.post('clinic-1', 'user-1', 'entry-1'),
    ).rejects.toThrow('cerrado');
    expect(mockPrisma.journalEntry.update).not.toHaveBeenCalled();
  });

  it('no permite editar un asiento contabilizado', async () => {
    mockPrisma.journalEntry.findFirst.mockResolvedValueOnce({
      ...baseEntry,
      status: JournalEntryStatus.POSTED,
    });

    await expect(
      service.update('clinic-1', 'user-1', 'entry-1', {
        description: 'Intento',
      }),
    ).rejects.toThrow('borrador');
  });

  it('no permite eliminar un asiento contabilizado', async () => {
    mockPrisma.journalEntry.findFirst.mockResolvedValueOnce({
      ...baseEntry,
      status: JournalEntryStatus.POSTED,
    });

    await expect(
      service.remove('clinic-1', 'user-1', 'entry-1'),
    ).rejects.toThrow('borrador');
    expect(mockPrisma.journalEntry.delete).not.toHaveBeenCalled();
  });

  it('genera contra-asiento invirtiendo Debe y Haber', async () => {
    mockPrisma.journalEntry.findFirst.mockResolvedValueOnce({
      ...baseEntry,
      status: JournalEntryStatus.POSTED,
      entryNumber: 'CI-2026-000001',
      sourceType: 'PAYMENT_RECEIPT',
      sourceId: 'receipt-1',
    });

    const result = await service.reverse('clinic-1', 'user-1', 'entry-1', {
      reason: 'Anulación de recibo',
    });

    const createData = mockPrisma.journalEntry.create.mock.calls[0][0].data;
    expect(createData.category).toBe(VoucherCategory.TRANSFER);
    expect(createData.status).toBe(JournalEntryStatus.POSTED);
    expect(createData.lines.create[0].credit.toString()).toBe('100');
    expect(createData.lines.create[1].debit.toString()).toBe('100');
    expect(createData.reference).toBe('CI-2026-000001');
    expect(mockPrisma.journalEntry.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'entry-1' },
        data: expect.objectContaining({
          status: JournalEntryStatus.REVERSED,
          reversedEntryId: result.data.id,
        }),
      }),
    );
    expect(mockAudit.log).toHaveBeenCalled();
  });

  it('rechaza revertir dos veces el mismo asiento', async () => {
    mockPrisma.journalEntry.findFirst.mockResolvedValueOnce({
      ...baseEntry,
      status: JournalEntryStatus.REVERSED,
      reversedEntryId: 'entry-2',
    });

    await expect(
      service.reverse('clinic-1', 'user-1', 'entry-1', { reason: 'Duplicado' }),
    ).rejects.toThrow('ya fue revertido');
    expect(mockPrisma.journalEntry.create).not.toHaveBeenCalled();
  });
});
