import { BadRequestException, ConflictException } from '@nestjs/common';
import { AccountType, NormalBalance } from '@poli-erp/database';
import { AccountingService } from './accounting.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';

const mockPrisma = {
  account: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  costCenter: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
  },
  accountingMapping: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    upsert: jest.fn(),
  },
  fiscalYear: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    findUniqueOrThrow: jest.fn(),
  },
  fiscalPeriod: {
    createMany: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockAudit = { log: jest.fn().mockResolvedValue(undefined) };
const mockPosting = {
  postAutomaticEntry: jest.fn(),
};

const account = (overrides: Record<string, unknown> = {}) => ({
  id: 'account-1',
  clinicId: 'clinic-1',
  parentId: null,
  code: '1',
  name: 'ACTIVO',
  level: 1,
  type: AccountType.ASSET,
  normalBalance: NormalBalance.DEBIT,
  allowMovements: false,
  isSystem: true,
  isActive: true,
  ...overrides,
});

describe('AccountingService', () => {
  let service: AccountingService;

  beforeEach(() => {
    service = new AccountingService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
      mockPosting as never,
    );
    jest.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma),
    );
  });

  it('devuelve el plan de cuentas como árbol jerárquico', async () => {
    mockPrisma.account.findMany.mockResolvedValue([
      account(),
      account({ id: 'account-2', parentId: 'account-1', code: '1.1', level: 2, name: 'CORRIENTE' }),
    ]);

    const result = await service.getAccounts('clinic-1', {});
    const roots = result.data as Array<{
      code: string;
      children: Array<{ code: string }>;
    }>;

    expect(roots).toHaveLength(1);
    expect(roots[0].children).toHaveLength(1);
    expect(roots[0].children[0].code).toBe('1.1');
  });

  it('rechaza códigos duplicados al crear una cuenta', async () => {
    mockPrisma.account.findFirst.mockResolvedValueOnce({ id: 'existing' });

    await expect(
      service.createAccount('clinic-1', 'user-1', {
        code: '4.1.01.001',
        name: 'Duplicada',
        type: AccountType.REVENUE,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('valida que la subcuenta coincida con el tipo y código del padre', async () => {
    mockPrisma.account.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(
        account({ id: 'parent', code: '4.1', level: 2, type: AccountType.REVENUE }),
      );

    await expect(
      service.createAccount('clinic-1', 'user-1', {
        code: '4.2.01.001',
        name: 'Subcuenta',
        parentId: 'parent',
        type: AccountType.REVENUE,
      }),
    ).rejects.toThrow('debe comenzar con 4.1.');
  });

  it('no permite desactivar una cuenta del sistema', async () => {
    mockPrisma.account.findFirst.mockResolvedValueOnce({
      ...account({ isSystem: true }),
      _count: { children: 0 },
    });

    await expect(
      service.updateAccount('clinic-1', 'user-1', 'account-1', {
        isActive: false,
      }),
    ).rejects.toThrow('cuenta del sistema');
  });

  it('no permite movimientos directos en una cuenta con subcuentas', async () => {
    mockPrisma.account.findFirst.mockResolvedValueOnce({
      ...account({ isSystem: false }),
      _count: { children: 2 },
    });

    await expect(
      service.updateAccount('clinic-1', 'user-1', 'account-1', {
        allowMovements: true,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('crea una gestión con 12 períodos', async () => {
    mockPrisma.fiscalYear.findFirst.mockResolvedValueOnce(null);
    mockPrisma.fiscalYear.create.mockResolvedValue({
      id: 'year-1',
      year: 2027,
      name: 'Gestión 2027',
      startDate: new Date(Date.UTC(2027, 0, 1)),
      endDate: new Date(Date.UTC(2027, 11, 31)),
    });
    mockPrisma.fiscalYear.findUniqueOrThrow.mockResolvedValue({
      id: 'year-1',
      year: 2027,
      periods: Array.from({ length: 12 }, (_, index) => ({
        id: `period-${index + 1}`,
        month: index + 1,
        status: 'OPEN',
      })),
    });

    const result = await service.createFiscalYear('clinic-1', 'user-1', {
      year: 2027,
    });

    expect(mockPrisma.fiscalPeriod.createMany).toHaveBeenCalledTimes(1);
    const data = mockPrisma.fiscalPeriod.createMany.mock.calls[0][0].data;
    expect(data).toHaveLength(12);
    expect(data[0].startDate.toISOString().slice(0, 10)).toBe('2027-01-01');
    expect(data[11].endDate.toISOString().slice(0, 10)).toBe('2027-12-31');
    expect(result.data.periods).toHaveLength(12);
  });

  it('cierra un período abierto', async () => {
    mockPrisma.fiscalPeriod.findFirst.mockResolvedValueOnce({
      id: 'period-1',
      clinicId: 'clinic-1',
      status: 'OPEN',
    });
    mockPrisma.fiscalPeriod.update.mockResolvedValue({
      id: 'period-1',
      status: 'CLOSED',
      closedById: 'user-1',
    });

    const result = await service.closePeriod(
      'clinic-1',
      'user-1',
      'period-1',
      { reason: 'Cierre mensual' },
    );

    expect(result.data.status).toBe('CLOSED');
    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CLOSE', entity: 'FiscalPeriod' }),
    );
  });

  it('rechaza cerrar un período ya cerrado', async () => {
    mockPrisma.fiscalPeriod.findFirst.mockResolvedValueOnce({
      id: 'period-1',
      clinicId: 'clinic-1',
      status: 'CLOSED',
    });

    await expect(
      service.closePeriod('clinic-1', 'user-1', 'period-1', {}),
    ).rejects.toThrow('ya está cerrado');
    expect(mockPrisma.fiscalPeriod.update).not.toHaveBeenCalled();
  });

  it('reabre un período cerrado con auditoría', async () => {
    mockPrisma.fiscalPeriod.findFirst.mockResolvedValueOnce({
      id: 'period-1',
      clinicId: 'clinic-1',
      status: 'CLOSED',
    });
    mockPrisma.fiscalPeriod.update.mockResolvedValue({
      id: 'period-1',
      status: 'OPEN',
    });

    const result = await service.reopenPeriod(
      'clinic-1',
      'user-1',
      'period-1',
      { reason: 'Ajuste autorizado' },
    );

    expect(result.data.status).toBe('OPEN');
    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'OTHER',
        entity: 'FiscalPeriod',
      }),
    );
  });

  it('rechaza mapeos con cuentas que no permiten movimientos', async () => {
    mockPrisma.account.findFirst
      .mockResolvedValueOnce(account({ allowMovements: false }))
      .mockResolvedValueOnce(account({ id: 'account-2', allowMovements: true }));

    await expect(
      service.updateMapping('clinic-1', 'user-1', 'RECEIPT_CASH', {
        debitAccountId: 'account-1',
        creditAccountId: 'account-2',
      }),
    ).rejects.toThrow('deben permitir movimientos');
  });
});
