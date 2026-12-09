import { BadRequestException } from '@nestjs/common';
import {
  CashSessionStatus,
  PaymentMethod,
  Prisma,
  ReceiptStatus,
  ServiceOrderStatus,
} from '@poli-erp/database';
import { ReceiptsService } from './receipts.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';

const mockPrisma = {
  paymentReceipt: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    aggregate: jest.fn(),
  },
  serviceOrder: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  patient: { findFirst: jest.fn() },
  cashSession: { findFirst: jest.fn() },
  cashVoucher: { create: jest.fn() },
  clinic: { findUnique: jest.fn() },
  accountingMapping: { findMany: jest.fn().mockResolvedValue([]) },
  $transaction: jest.fn(),
  $executeRaw: jest.fn(),
};

const mockAudit = { log: jest.fn().mockResolvedValue(undefined) };
const mockSequences = {
  nextNumber: jest.fn(
    (_tx: unknown, _clinicId: string, _type: string, prefix: string) =>
      Promise.resolve(`${prefix}-2026-000001`),
  ),
};
const mockPosting = {
  postAutomaticEntry: jest.fn().mockResolvedValue(null),
  reverseAutomaticEntry: jest.fn().mockResolvedValue(null),
};

const order = {
  id: 'order-1',
  patientId: 'patient-1',
  orderNumber: 'OS-2026-000001',
  balance: new Prisma.Decimal(350),
  status: ServiceOrderStatus.PENDING_PAYMENT,
  isActive: true,
};

describe('ReceiptsService', () => {
  let service: ReceiptsService;

  beforeEach(() => {
    service = new ReceiptsService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
      mockSequences as unknown as DocumentSequenceService,
      mockPosting as never,
    );
    jest.clearAllMocks();

    mockPrisma.serviceOrder.findFirst.mockResolvedValue(order);
    mockPrisma.serviceOrder.findUnique.mockResolvedValue({
      id: 'order-1',
      patientPayable: new Prisma.Decimal(350),
      status: ServiceOrderStatus.PENDING_PAYMENT,
    });
    mockPrisma.serviceOrder.update.mockResolvedValue({
      id: 'order-1',
      paidAmount: new Prisma.Decimal(100),
      balance: new Prisma.Decimal(250),
      status: ServiceOrderStatus.PARTIALLY_PAID,
    });
    mockPrisma.patient.findFirst.mockResolvedValue({ id: 'patient-1' });
    mockPrisma.cashSession.findFirst.mockResolvedValue({
      id: 'session-1',
      status: CashSessionStatus.OPEN,
    });
    mockPrisma.clinic.findUnique.mockResolvedValue({ currency: 'BOB' });
    mockPrisma.paymentReceipt.aggregate.mockResolvedValue({
      _sum: { amount: new Prisma.Decimal(100) },
    });
    mockPrisma.paymentReceipt.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'receipt-1',
        ...data,
      }),
    );
    mockPrisma.paymentReceipt.update.mockResolvedValue({
      id: 'receipt-1',
      status: ReceiptStatus.VOIDED,
    });
    mockPrisma.cashVoucher.create.mockResolvedValue({
      id: 'voucher-1',
      voucherNumber: 'VAL-2026-000001',
      type: 'REFUND',
    });
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma),
    );
  });

  it('emite un recibo en efectivo, calcula cambio y actualiza la orden', async () => {
    const result = await service.create('clinic-1', 'user-1', {
      serviceOrderId: 'order-1',
      amount: 100,
      receivedAmount: 120,
      method: PaymentMethod.CASH,
    });

    expect(result.success).toBe(true);
    expect(result.data.receiptNumber).toBe('REC-2026-000001');
    expect(result.data.cashSessionId).toBe('session-1');
    expect(result.data.changeAmount?.toString()).toBe('20');
    expect(result.data.concept).toBe('Cobro de orden OS-2026-000001');
    expect(mockSequences.nextNumber).toHaveBeenCalledWith(
      mockPrisma,
      'clinic-1',
      'RECEIPT',
      'REC',
    );
    expect(mockPrisma.serviceOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'order-1' },
        data: expect.objectContaining({
          paidAmount: expect.anything(),
          status: ServiceOrderStatus.PARTIALLY_PAID,
        }),
      }),
    );
    expect(mockAudit.log).toHaveBeenCalled();
  });

  it('rechaza un monto mayor al saldo de la orden', async () => {
    mockPrisma.serviceOrder.findFirst.mockResolvedValue({
      ...order,
      balance: new Prisma.Decimal(50),
    });

    await expect(
      service.create('clinic-1', 'user-1', {
        serviceOrderId: 'order-1',
        amount: 100,
        method: PaymentMethod.TRANSFER,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.paymentReceipt.create).not.toHaveBeenCalled();
  });

  it('rechaza un desglose MIXED cuya suma no coincide', async () => {
    await expect(
      service.create('clinic-1', 'user-1', {
        patientId: 'patient-1',
        amount: 100,
        method: PaymentMethod.MIXED,
        paymentDetails: [
          { method: PaymentMethod.CASH, amount: 40 },
          { method: PaymentMethod.QR, amount: 50 },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('permite MIXED sin efectivo y sin sesión de caja', async () => {
    const result = await service.create('clinic-1', 'user-1', {
      patientId: 'patient-1',
      amount: 100,
      method: PaymentMethod.MIXED,
      paymentDetails: [
        { method: PaymentMethod.CARD, amount: 40 },
        { method: PaymentMethod.TRANSFER, amount: 60 },
      ],
    });

    expect(result.data.cashSessionId).toBeNull();
    expect(mockPrisma.cashSession.findFirst).not.toHaveBeenCalled();
    expect(mockPrisma.paymentReceipt.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          method: PaymentMethod.MIXED,
          paymentDetails: [
            { method: PaymentMethod.CARD, amount: 40 },
            { method: PaymentMethod.TRANSFER, amount: 60 },
          ],
        }),
      }),
    );
  });

  it('calcula el cambio sobre la porción en efectivo de un pago MIXED', async () => {
    const result = await service.create('clinic-1', 'user-1', {
      serviceOrderId: 'order-1',
      amount: 250,
      receivedAmount: 120,
      method: PaymentMethod.MIXED,
      paymentDetails: [
        { method: PaymentMethod.QR, amount: 150 },
        { method: PaymentMethod.CASH, amount: 100 },
      ],
    });

    expect(result.data.changeAmount?.toString()).toBe('20');
    expect(result.data.cashSessionId).toBe('session-1');
  });

  it('exige caja abierta cuando el pago incluye efectivo', async () => {
    mockPrisma.cashSession.findFirst.mockResolvedValue(null);

    await expect(
      service.create('clinic-1', 'user-1', {
        patientId: 'patient-1',
        amount: 100,
        method: PaymentMethod.CASH,
      }),
    ).rejects.toThrow('Debe abrir una caja para cobrar en efectivo');
  });

  it('anula un recibo de caja cerrada y genera vale de devolución', async () => {
    mockPrisma.paymentReceipt.findFirst.mockResolvedValue({
      id: 'receipt-1',
      clinicId: 'clinic-1',
      receiptNumber: 'REC-2026-000001',
      status: ReceiptStatus.ISSUED,
      amount: new Prisma.Decimal(100),
      cashSessionId: 'session-1',
      cashSession: { id: 'session-1', status: CashSessionStatus.CLOSED },
      patient: { firstName: 'Ana', lastName: 'Pérez' },
      serviceOrderId: 'order-1',
      serviceOrder: { id: 'order-1', orderNumber: 'OS-2026-000001' },
    });
    mockPrisma.cashSession.findFirst
      .mockResolvedValueOnce({ id: 'session-2', status: CashSessionStatus.OPEN })
      .mockResolvedValueOnce({ id: 'session-2' });
    mockPrisma.paymentReceipt.aggregate.mockResolvedValue({
      _sum: { amount: new Prisma.Decimal(0) },
    });

    const result = await service.voidReceipt('clinic-1', 'user-1', 'receipt-1', {
      reason: 'Paciente solicitó devolución',
    });

    expect(result.refundVoucher).toBeDefined();
    expect(mockSequences.nextNumber).toHaveBeenCalledWith(
      mockPrisma,
      'clinic-1',
      'CASH_VOUCHER',
      'VAL',
    );
    expect(mockPrisma.cashVoucher.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'REFUND',
          amount: expect.anything(),
          beneficiary: 'Ana Pérez',
          reference: 'receipt-1',
          cashSessionId: 'session-2',
        }),
      }),
    );
    expect(mockPrisma.serviceOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: ServiceOrderStatus.PENDING_PAYMENT,
        }),
      }),
    );
  });

  it('rechaza anular un recibo ya anulado', async () => {
    mockPrisma.paymentReceipt.findFirst.mockResolvedValue({
      id: 'receipt-1',
      clinicId: 'clinic-1',
      status: ReceiptStatus.VOIDED,
      cashSession: null,
      patient: { firstName: 'Ana', lastName: 'Pérez' },
      serviceOrderId: null,
    });

    await expect(
      service.voidReceipt('clinic-1', 'user-1', 'receipt-1', {
        reason: 'Duplicado',
      }),
    ).rejects.toThrow('El recibo ya está anulado');
    expect(mockPrisma.paymentReceipt.update).not.toHaveBeenCalled();
  });
});
