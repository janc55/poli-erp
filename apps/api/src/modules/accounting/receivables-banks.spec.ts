import { BadRequestException } from '@nestjs/common';
import { Prisma, ReceivablePayableStatus } from '@poli-erp/database';
import { ReceivablesService } from './receivables-payables.service';
import { BankAccountsService } from './bank-accounts.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';

const mockPrisma = {
  accountsReceivable: {
    findFirst: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  },
  patient: { findFirst: jest.fn() },
  insuranceProvider: { findFirst: jest.fn() },
  serviceOrder: { findFirst: jest.fn() },
  bankAccount: { findFirst: jest.fn(), findMany: jest.fn() },
  bankReconciliation: { create: jest.fn(), findMany: jest.fn() },
  $transaction: jest.fn(),
  $executeRaw: jest.fn(),
};

const mockAudit = { log: jest.fn().mockResolvedValue(undefined) };
const mockPosting = {
  postAutomaticEntry: jest.fn().mockResolvedValue(null),
  reverseAutomaticEntry: jest.fn().mockResolvedValue(null),
};

describe('ReceivablesService', () => {
  let service: ReceivablesService;

  beforeEach(() => {
    service = new ReceivablesService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
      mockPosting as never,
    );
    jest.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma),
    );
  });

  it('registra un pago parcial y deja saldo', async () => {
    mockPrisma.accountsReceivable.findFirst.mockResolvedValueOnce({
      id: 'ar-1',
      clinicId: 'clinic-1',
      status: ReceivablePayableStatus.OPEN,
      originalAmount: new Prisma.Decimal(500),
      paidAmount: new Prisma.Decimal(0),
      balance: new Prisma.Decimal(500),
    });
    mockPrisma.accountsReceivable.update.mockResolvedValue({
      id: 'ar-1',
      status: ReceivablePayableStatus.PARTIAL,
      paidAmount: new Prisma.Decimal(200),
      balance: new Prisma.Decimal(300),
    });

    const result = await service.pay('clinic-1', 'user-1', 'ar-1', {
      amount: 200,
    });

    expect(result.data.status).toBe(ReceivablePayableStatus.PARTIAL);
    expect(result.data.balance.toString()).toBe('300');
    expect(mockPrisma.accountsReceivable.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          paidAmount: expect.anything(),
          balance: expect.anything(),
          status: ReceivablePayableStatus.PARTIAL,
        }),
      }),
    );
    expect(mockAudit.log).toHaveBeenCalled();
  });

  it('rechaza un sobrepago', async () => {
    mockPrisma.accountsReceivable.findFirst.mockResolvedValueOnce({
      id: 'ar-1',
      clinicId: 'clinic-1',
      status: ReceivablePayableStatus.OPEN,
      paidAmount: new Prisma.Decimal(0),
      balance: new Prisma.Decimal(100),
    });

    await expect(
      service.pay('clinic-1', 'user-1', 'ar-1', { amount: 150 }),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.accountsReceivable.update).not.toHaveBeenCalled();
  });
});

describe('BankAccountsService', () => {
  let service: BankAccountsService;

  beforeEach(() => {
    service = new BankAccountsService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
    );
    jest.clearAllMocks();
  });

  it('guarda la diferencia exacta de conciliación', async () => {
    mockPrisma.bankAccount.findFirst.mockResolvedValueOnce({
      id: 'bank-1',
      clinicId: 'clinic-1',
      currentBalance: new Prisma.Decimal(1000),
    });
    mockPrisma.bankReconciliation.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'reconciliation-1',
        ...data,
      }),
    );

    const result = await service.reconcile('clinic-1', 'user-1', 'bank-1', {
      periodEnd: '2026-12-31',
      statementBalance: 1050,
    });

    expect(result.data.bookBalance.toString()).toBe('1000');
    expect(result.data.statementBalance.toString()).toBe('1050');
    expect(result.data.difference.toString()).toBe('50');
    expect(mockAudit.log).toHaveBeenCalled();
  });
});
