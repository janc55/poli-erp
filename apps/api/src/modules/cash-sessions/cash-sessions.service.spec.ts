import {
  CashSessionStatus,
  CashVoucherType,
  PaymentMethod,
  Prisma,
  ReceiptStatus,
} from '@poli-erp/database';
import { CashSessionsService } from './cash-sessions.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';

const mockPrisma = {
  cashSession: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  cashRegister: { findMany: jest.fn() },
  $transaction: jest.fn(),
  $executeRaw: jest.fn(),
};

const mockAudit = { log: jest.fn().mockResolvedValue(undefined) };
const mockPosting = {
  postAutomaticEntry: jest.fn().mockResolvedValue(null),
  reverseAutomaticEntry: jest.fn().mockResolvedValue(null),
};

const sessionBase = {
  id: 'session-1',
  status: CashSessionStatus.OPEN,
  openingAmount: new Prisma.Decimal(100),
  closingAmount: null,
  expectedAmount: null,
  difference: null,
  notes: null,
  cashRegister: { id: 'register-1', clinicId: 'clinic-1', name: 'Caja 1' },
  openedBy: { firstName: 'Ana', lastName: 'Pérez' },
  closedBy: null,
  payments: [
    { method: PaymentMethod.CASH, amount: new Prisma.Decimal(30) },
  ],
  paymentReceipts: [
    {
      id: 'receipt-1',
      status: ReceiptStatus.ISSUED,
      method: PaymentMethod.CASH,
      amount: new Prisma.Decimal(50),
      paymentDetails: null,
      issuedAt: new Date('2026-12-04T10:00:00Z'),
      patient: { id: 'patient-1', firstName: 'Ana', lastName: 'Pérez', dni: '123' },
      serviceOrder: { id: 'order-1', orderNumber: 'OS-2026-000001' },
      issuedBy: { id: 'user-1', firstName: 'Caja', lastName: 'Uno' },
      voidedBy: null,
    },
    {
      id: 'receipt-2',
      status: ReceiptStatus.ISSUED,
      method: PaymentMethod.MIXED,
      amount: new Prisma.Decimal(100),
      paymentDetails: [
        { method: PaymentMethod.CASH, amount: 20 },
        { method: PaymentMethod.QR, amount: 80 },
      ],
      issuedAt: new Date('2026-12-04T10:05:00Z'),
      patient: { id: 'patient-1', firstName: 'Ana', lastName: 'Pérez', dni: '123' },
      serviceOrder: null,
      issuedBy: { id: 'user-1', firstName: 'Caja', lastName: 'Uno' },
      voidedBy: null,
    },
    {
      id: 'receipt-3',
      status: ReceiptStatus.ISSUED,
      method: PaymentMethod.QR,
      amount: new Prisma.Decimal(999),
      paymentDetails: null,
      issuedAt: new Date('2026-12-04T10:10:00Z'),
      patient: { id: 'patient-1', firstName: 'Ana', lastName: 'Pérez', dni: '123' },
      serviceOrder: null,
      issuedBy: { id: 'user-1', firstName: 'Caja', lastName: 'Uno' },
      voidedBy: null,
    },
  ],
  cashVouchers: [
    {
      id: 'voucher-1',
      status: ReceiptStatus.ISSUED,
      type: CashVoucherType.INCOME,
      amount: new Prisma.Decimal(10),
      issuedAt: new Date('2026-12-04T10:15:00Z'),
      createdBy: { id: 'user-1', firstName: 'Caja', lastName: 'Uno' },
    },
    {
      id: 'voucher-2',
      status: ReceiptStatus.ISSUED,
      type: CashVoucherType.EXPENSE,
      amount: new Prisma.Decimal(5),
      issuedAt: new Date('2026-12-04T10:20:00Z'),
      createdBy: { id: 'user-1', firstName: 'Caja', lastName: 'Uno' },
    },
    {
      id: 'voucher-3',
      status: ReceiptStatus.ISSUED,
      type: CashVoucherType.REFUND,
      amount: new Prisma.Decimal(7),
      issuedAt: new Date('2026-12-04T10:25:00Z'),
      createdBy: { id: 'user-1', firstName: 'Caja', lastName: 'Uno' },
    },
  ],
};

describe('CashSessionsService', () => {
  let service: CashSessionsService;

  beforeEach(() => {
    service = new CashSessionsService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
      mockPosting as never,
    );
    jest.clearAllMocks();
    mockPrisma.cashSession.findUnique.mockResolvedValue(sessionBase);
    mockPrisma.cashSession.update.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        ...sessionBase,
        ...data,
      }),
    );
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma),
    );
  });

  it('calcula el arqueo con recibos, vales y pagos legacy', async () => {
    const result = await service.close('clinic-1', 'user-1', 'session-1', {
      closingAmount: 200,
    });

    const data = mockPrisma.cashSession.update.mock.calls[0][0].data;
    expect(data.expectedAmount.toString()).toBe('198');
    expect(data.difference.toString()).toBe('2');
    expect(data.closingAmount.toString()).toBe('200');
    expect(data.status).toBe(CashSessionStatus.CLOSED);
    expect(result.summary.expectedAmount.toString()).toBe('198');
    expect(result.summary.difference.toString()).toBe('2');
    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CLOSE', entity: 'CashSession' }),
      mockPrisma,
    );
  });

  it('rechaza cerrar una sesión ya cerrada', async () => {
    mockPrisma.cashSession.findUnique.mockResolvedValue({
      ...sessionBase,
      status: CashSessionStatus.CLOSED,
    });

    await expect(
      service.close('clinic-1', 'user-1', 'session-1', { closingAmount: 100 }),
    ).rejects.toThrow('La sesión ya está cerrada');
    expect(mockPrisma.cashSession.update).not.toHaveBeenCalled();
  });

  it('reporta desglose por método incluyendo el efectivo de pagos MIXED', async () => {
    mockPrisma.cashSession.findUnique.mockResolvedValue({
      ...sessionBase,
      status: CashSessionStatus.CLOSED,
      expectedAmount: new Prisma.Decimal(198),
      closingAmount: new Prisma.Decimal(200),
      difference: new Prisma.Decimal(2),
    });

    const result = await service.report('clinic-1', 'session-1');
    const summary = result.data.summary;

    expect(summary.receipts.count).toBe(3);
    expect(summary.receipts.byMethod.CASH).toBe(50);
    expect(summary.receipts.byMethod.MIXED).toBe(100);
    expect(summary.receipts.byMethod.QR).toBe(999);
    expect(summary.receipts.mixedBreakdown.CASH).toBe(20);
    expect(summary.receipts.mixedBreakdown.QR).toBe(80);
    expect(summary.vouchers.byType.INCOME).toBe(10);
    expect(summary.vouchers.byType.EXPENSE).toBe(5);
    expect(summary.vouchers.byType.REFUND).toBe(7);
    expect(summary.legacyPayments.byMethod.CASH).toBe(30);
    expect(summary.cashExpected).toBe(198);
    expect(summary.expectedAmount).toBe(198);
    expect(summary.difference).toBe(2);
  });

  it('impide reportar una sesión de otra clínica', async () => {
    mockPrisma.cashSession.findUnique.mockResolvedValue({
      ...sessionBase,
      cashRegister: { clinicId: 'clinic-2' },
    });

    await expect(service.report('clinic-1', 'session-1')).rejects.toThrow(
      'Sesión no encontrada',
    );
  });
});
