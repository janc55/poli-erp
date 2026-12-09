import { BadRequestException } from '@nestjs/common';
import {
  CashSessionStatus,
  CashVoucherType,
  ReceiptStatus,
} from '@poli-erp/database';
import { CashVouchersService } from './cash-vouchers.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';

const mockPrisma = {
  cashSession: { findFirst: jest.fn() },
  cashVoucher: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  $transaction: jest.fn(),
  $executeRaw: jest.fn(),
};

const mockAudit = { log: jest.fn().mockResolvedValue(undefined) };
const mockSequences = {
  nextNumber: jest.fn().mockResolvedValue('VAL-2026-000001'),
};
const mockPosting = {
  postAutomaticEntry: jest.fn().mockResolvedValue(null),
  reverseAutomaticEntry: jest.fn().mockResolvedValue(null),
};

describe('CashVouchersService', () => {
  let service: CashVouchersService;

  beforeEach(() => {
    service = new CashVouchersService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
      mockSequences as unknown as DocumentSequenceService,
      mockPosting as never,
    );
    jest.clearAllMocks();
    mockPrisma.cashSession.findFirst.mockResolvedValue({
      id: 'session-1',
      status: CashSessionStatus.OPEN,
    });
    mockPrisma.cashVoucher.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'voucher-1',
        ...data,
        createdBy: { id: 'user-1', firstName: 'Caja', lastName: 'Uno' },
      }),
    );
    mockPrisma.cashVoucher.update.mockResolvedValue({
      id: 'voucher-1',
      status: ReceiptStatus.VOIDED,
    });
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma),
    );
  });

  it('emite un vale de egreso con secuencia VAL', async () => {
    const result = await service.create('clinic-1', 'user-1', 'session-1', {
      type: CashVoucherType.EXPENSE,
      amount: 25,
      beneficiary: 'Proveedor de limpieza',
      concept: 'Insumos de aseo',
      reference: 'FAC-001',
    });

    expect(result.data.voucherNumber).toBe('VAL-2026-000001');
    expect(result.data.amount.toString()).toBe('25');
    expect(result.data.status).toBe(ReceiptStatus.ISSUED);
    expect(mockSequences.nextNumber).toHaveBeenCalledWith(
      mockPrisma,
      'clinic-1',
      'CASH_VOUCHER',
      'VAL',
    );
    expect(mockAudit.log).toHaveBeenCalled();
  });

  it('rechaza emitir un vale en una caja cerrada', async () => {
    mockPrisma.cashSession.findFirst.mockResolvedValue({
      id: 'session-1',
      status: CashSessionStatus.CLOSED,
    });

    await expect(
      service.create('clinic-1', 'user-1', 'session-1', {
        type: CashVoucherType.INCOME,
        amount: 10,
        beneficiary: 'Donación',
        concept: 'Ingreso extraordinario',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.cashVoucher.create).not.toHaveBeenCalled();
  });

  it('anula un vale emitido en una caja abierta', async () => {
    mockPrisma.cashVoucher.findFirst.mockResolvedValue({
      id: 'voucher-1',
      clinicId: 'clinic-1',
      status: ReceiptStatus.ISSUED,
      cashSessionId: 'session-1',
      cashSession: { id: 'session-1', status: CashSessionStatus.OPEN },
    });

    const result = await service.voidVoucher('clinic-1', 'user-1', 'voucher-1', {
      reason: 'Error de monto',
    });

    expect(result.success).toBe(true);
    expect(mockPrisma.cashVoucher.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'voucher-1' },
        data: expect.objectContaining({
          status: ReceiptStatus.VOIDED,
          voidReason: 'Error de monto',
        }),
      }),
    );
    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CANCEL', entity: 'CashVoucher' }),
      mockPrisma,
    );
  });

  it('rechaza anular un vale de una caja cerrada', async () => {
    mockPrisma.cashVoucher.findFirst.mockResolvedValue({
      id: 'voucher-1',
      clinicId: 'clinic-1',
      status: ReceiptStatus.ISSUED,
      cashSessionId: 'session-1',
      cashSession: { id: 'session-1', status: CashSessionStatus.CLOSED },
    });

    await expect(
      service.voidVoucher('clinic-1', 'user-1', 'voucher-1', {
        reason: 'Error',
      }),
    ).rejects.toThrow('No se puede anular un vale de una caja cerrada');
    expect(mockPrisma.cashVoucher.update).not.toHaveBeenCalled();
  });
});
