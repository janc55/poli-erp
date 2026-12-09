import {
  AccountType,
  NormalBalance,
  Prisma,
} from '@poli-erp/database';
import { AccountingReportsService } from './reports.service';
import { PrismaService } from '../../shared/prisma/prisma.service';

const mockPrisma = {
  journalEntryLine: {
    aggregate: jest.fn(),
    groupBy: jest.fn(),
    findMany: jest.fn(),
  },
  account: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
  },
  fiscalYear: { findFirst: jest.fn() },
  accountsReceivable: { aggregate: jest.fn() },
  accountsPayable: { aggregate: jest.fn() },
};

const account = (overrides: Record<string, unknown> = {}) => ({
  id: 'account-1',
  clinicId: 'clinic-1',
  parentId: null,
  code: '1.1.01.001',
  name: 'Caja General',
  level: 4,
  type: AccountType.ASSET,
  normalBalance: NormalBalance.DEBIT,
  allowMovements: true,
  isActive: true,
  ...overrides,
});

const sum = (debit: number, credit: number) => ({
  _sum: {
    debit: new Prisma.Decimal(debit),
    credit: new Prisma.Decimal(credit),
  },
});

describe('AccountingReportsService', () => {
  let service: AccountingReportsService;

  beforeEach(() => {
    service = new AccountingReportsService(
      mockPrisma as unknown as PrismaService,
    );
    jest.clearAllMocks();
  });

  it('construye un balance de sumas y saldos cuadrado', async () => {
    mockPrisma.journalEntryLine.groupBy.mockResolvedValue([
      { accountId: 'account-1', ...sum(100, 0) },
      { accountId: 'account-2', ...sum(0, 100) },
    ]);
    mockPrisma.account.findMany.mockResolvedValue([
      account(),
      account({
        id: 'account-2',
        code: '4.1.01.001',
        name: 'Ingresos por consultas',
        type: AccountType.REVENUE,
        normalBalance: NormalBalance.CREDIT,
      }),
    ]);

    const result = await service.trialBalance('clinic-1', {
      start: '2026-01-01',
      end: '2026-12-31',
    });

    expect(result.data.balanced).toBe(true);
    expect(result.data.rows).toHaveLength(2);
    expect(String(result.data.totals.debit)).toBe('100');
    expect(String(result.data.totals.credit)).toBe('100');
    expect(String(result.data.totals.balanceDebit)).toBe('100');
    expect(String(result.data.totals.balanceCredit)).toBe('100');
  });

  it('calcula el estado de resultados y el resultado neto', async () => {
    mockPrisma.journalEntryLine.groupBy.mockResolvedValue([
      { accountId: 'revenue', ...sum(0, 1000) },
      { accountId: 'cost', ...sum(300, 0) },
      { accountId: 'expense', ...sum(200, 0) },
    ]);
    mockPrisma.account.findMany.mockResolvedValue([
      account({
        id: 'revenue',
        code: '4.1.01.001',
        name: 'Ingresos',
        type: AccountType.REVENUE,
        normalBalance: NormalBalance.CREDIT,
      }),
      account({
        id: 'cost',
        code: '5.1.01.001',
        name: 'Costo',
        type: AccountType.COST,
      }),
      account({
        id: 'expense',
        code: '6.1.03.001',
        name: 'Gasto',
        type: AccountType.EXPENSE,
      }),
    ]);

    const result = await service.incomeStatement('clinic-1', {
      start: '2026-01-01',
      end: '2026-12-31',
    });

    expect(String(result.data.totals.revenue)).toBe('1000');
    expect(String(result.data.totals.cost)).toBe('300');
    expect(String(result.data.totals.expense)).toBe('200');
    expect(String(result.data.totals.grossProfit)).toBe('700');
    expect(String(result.data.totals.netIncome)).toBe('500');
  });

  it('cumple la ecuación Activo = Pasivo + Patrimonio + Resultado', async () => {
    mockPrisma.journalEntryLine.groupBy.mockResolvedValue([
      { accountId: 'asset', ...sum(1100, 0) },
      { accountId: 'liability', ...sum(0, 400) },
      { accountId: 'equity', ...sum(0, 500) },
      { accountId: 'revenue', ...sum(0, 300) },
      { accountId: 'expense', ...sum(100, 0) },
    ]);
    mockPrisma.account.findMany.mockResolvedValue([
      account({ id: 'asset' }),
      account({
        id: 'liability',
        code: '2.1.01.001',
        name: 'CxP',
        type: AccountType.LIABILITY,
        normalBalance: NormalBalance.CREDIT,
      }),
      account({
        id: 'equity',
        code: '3.1.01.001',
        name: 'Capital',
        type: AccountType.EQUITY,
        normalBalance: NormalBalance.CREDIT,
      }),
      account({
        id: 'revenue',
        code: '4.1.01.001',
        name: 'Ingresos',
        type: AccountType.REVENUE,
        normalBalance: NormalBalance.CREDIT,
      }),
      account({
        id: 'expense',
        code: '6.1.03.001',
        name: 'Gasto',
        type: AccountType.EXPENSE,
      }),
    ]);

    const result = await service.balanceSheet('clinic-1', {
      asOf: '2026-12-31',
    });

    expect(String(result.data.totals.assets)).toBe('1100');
    expect(String(result.data.currentResult)).toBe('200');
    expect(String(result.data.totals.liabilitiesAndEquity)).toBe('1100');
    expect(result.data.balanced).toBe(true);
  });

  it('calcula el saldo anterior y acumulado del libro mayor', async () => {
    mockPrisma.account.findFirst.mockResolvedValue(account());
    mockPrisma.journalEntryLine.aggregate.mockResolvedValue(sum(100, 20));
    mockPrisma.journalEntryLine.findMany.mockResolvedValue([
      {
        id: 'line-1',
        lineNumber: 1,
        debit: new Prisma.Decimal(50),
        credit: new Prisma.Decimal(0),
        description: 'Ingreso',
        costCenter: null,
        journalEntry: {
          id: 'entry-1',
          entryNumber: 'CI-2026-000001',
          category: 'INCOME',
          entryDate: new Date('2026-12-01T00:00:00.000Z'),
          description: 'Cobro',
          reference: null,
          sourceType: 'PAYMENT_RECEIPT',
          sourceId: 'receipt-1',
        },
      },
      {
        id: 'line-2',
        lineNumber: 2,
        debit: new Prisma.Decimal(0),
        credit: new Prisma.Decimal(10),
        description: 'Egreso',
        costCenter: null,
        journalEntry: {
          id: 'entry-2',
          entryNumber: 'CE-2026-000001',
          category: 'EXPENSE',
          entryDate: new Date('2026-12-02T00:00:00.000Z'),
          description: 'Pago',
          reference: null,
          sourceType: 'CASH_VOUCHER',
          sourceId: 'voucher-1',
        },
      },
    ]);

    const result = await service.generalLedger('clinic-1', {
      accountId: 'account-1',
      start: '2026-12-01',
      end: '2026-12-31',
    });

    expect(String(result.data.openingBalance)).toBe('80');
    expect(String(result.data.rows[0].balance)).toBe('130');
    expect(String(result.data.rows[1].balance)).toBe('120');
    expect(String(result.data.closingBalance)).toBe('120');
    expect(String(result.data.totalDebit)).toBe('50');
    expect(String(result.data.totalCredit)).toBe('10');
  });

  it('rechaza una cuenta que no permite movimientos en el mayor', async () => {
    mockPrisma.account.findFirst.mockResolvedValue(
      account({ allowMovements: false }),
    );

    await expect(
      service.generalLedger('clinic-1', {
        accountId: 'account-1',
        start: '2026-01-01',
        end: '2026-12-31',
      }),
    ).rejects.toThrow('cuenta que permita movimientos');
  });

  it('marca descuadrado si las sumas no coinciden', async () => {
    mockPrisma.journalEntryLine.groupBy.mockResolvedValue([
      { accountId: 'account-1', ...sum(100, 0) },
      { accountId: 'account-2', ...sum(0, 90) },
    ]);
    mockPrisma.account.findMany.mockResolvedValue([
      account(),
      account({
        id: 'account-2',
        code: '4.1.01.001',
        name: 'Ingresos',
        type: AccountType.REVENUE,
        normalBalance: NormalBalance.CREDIT,
      }),
    ]);

    const result = await service.trialBalance('clinic-1', {
      start: '2026-01-01',
      end: '2026-12-31',
    });

    expect(result.data.balanced).toBe(false);
  });
});
