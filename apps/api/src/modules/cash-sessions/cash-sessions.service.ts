import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CashSessionStatus,
  CashVoucherType,
  PaymentMethod,
  Prisma,
  ReceiptStatus,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { AccountingPostingService } from '../accounting/posting.service';
import {
  CloseCashSessionDto,
  OpenCashSessionDto,
} from './dto/cash-session.dto';

const decimal = (value: number | string | Prisma.Decimal): Prisma.Decimal =>
  value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);

const money = (value: Prisma.Decimal): Prisma.Decimal =>
  value.toDecimalPlaces(2);

interface ReceiptLike {
  method: PaymentMethod;
  amount: Prisma.Decimal;
  paymentDetails: Prisma.JsonValue | null;
}

interface VoucherLike {
  type: CashVoucherType;
  amount: Prisma.Decimal;
}

interface SessionTotals {
  openingAmount: Prisma.Decimal;
  payments: Array<{ method: PaymentMethod; amount: Prisma.Decimal }>;
  paymentReceipts: ReceiptLike[];
  cashVouchers: VoucherLike[];
}

const cashPortionOfReceipt = (receipt: ReceiptLike): Prisma.Decimal => {
  if (receipt.method === PaymentMethod.CASH) {
    return money(decimal(receipt.amount));
  }
  if (
    receipt.method !== PaymentMethod.MIXED ||
    !Array.isArray(receipt.paymentDetails)
  ) {
    return decimal(0);
  }
  return money(
    (receipt.paymentDetails as Array<Record<string, unknown>>).reduce(
      (sum, detail) => {
        if (detail.method !== PaymentMethod.CASH) return sum;
        const amount = Number(detail.amount);
        return Number.isFinite(amount) ? sum.plus(decimal(amount)) : sum;
      },
      decimal(0),
    ),
  );
};

const expectedCash = (session: SessionTotals): Prisma.Decimal => {
  let total = decimal(session.openingAmount);
  for (const payment of session.payments) {
    if (payment.method === PaymentMethod.CASH) {
      total = total.plus(decimal(payment.amount));
    }
  }
  for (const receipt of session.paymentReceipts) {
    total = total.plus(cashPortionOfReceipt(receipt));
  }
  for (const voucher of session.cashVouchers) {
    total =
      voucher.type === CashVoucherType.INCOME
        ? total.plus(decimal(voucher.amount))
        : total.minus(decimal(voucher.amount));
  }
  return money(total);
};

@Injectable()
export class CashSessionsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private posting: AccountingPostingService,
  ) {}

  async list(clinicId: string) {
    const data = await this.prisma.cashSession.findMany({
      where: { cashRegister: { clinicId } },
      include: {
        cashRegister: true,
        openedBy: { select: { firstName: true, lastName: true } },
        closedBy: { select: { firstName: true, lastName: true } },
      },
      orderBy: { openedAt: 'desc' },
      take: 50,
    });
    return { success: true, data };
  }

  async active(clinicId: string) {
    const data = await this.prisma.cashSession.findMany({
      where: {
        cashRegister: { clinicId },
        status: CashSessionStatus.OPEN,
      },
      include: {
        cashRegister: true,
        openedBy: { select: { firstName: true, lastName: true } },
      },
    });
    return { success: true, data };
  }

  async open(clinicId: string, userId: string, dto: OpenCashSessionDto) {
    const register = await this.prisma.cashRegister.findFirst({
      where: { id: dto.cashRegisterId, clinicId, isActive: true },
    });
    if (!register) throw new NotFoundException('Caja no encontrada');

    const existing = await this.prisma.cashSession.findFirst({
      where: {
        cashRegisterId: dto.cashRegisterId,
        status: CashSessionStatus.OPEN,
      },
    });
    if (existing) {
      throw new BadRequestException('Ya hay una sesión abierta en esta caja');
    }

    const session = await this.prisma.cashSession.create({
      data: {
        cashRegisterId: dto.cashRegisterId,
        openedById: userId,
        openingAmount: money(decimal(dto.openingAmount)),
        status: CashSessionStatus.OPEN,
        notes: dto.notes,
      },
      include: { cashRegister: true },
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'CashSession',
      entityId: session.id,
      newData: session,
    });

    return { success: true, data: session };
  }

  async close(
    clinicId: string,
    userId: string,
    sessionId: string,
    dto: CloseCashSessionDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, `cash-session:${sessionId}`);

      const session = await tx.cashSession.findUnique({
        where: { id: sessionId },
        include: {
          cashRegister: true,
          openedBy: { select: { firstName: true, lastName: true } },
          payments: true,
          paymentReceipts: { where: { status: ReceiptStatus.ISSUED } },
          cashVouchers: { where: { status: ReceiptStatus.ISSUED } },
        },
      });
      if (!session || session.cashRegister.clinicId !== clinicId) {
        throw new NotFoundException('Sesión no encontrada');
      }
      if (session.status === CashSessionStatus.CLOSED) {
        throw new BadRequestException('La sesión ya está cerrada');
      }

      const expected = expectedCash(session);
      const closingAmount = money(decimal(dto.closingAmount));
      const difference = money(closingAmount.minus(expected));

      const updated = await tx.cashSession.update({
        where: { id: sessionId },
        data: {
          status: CashSessionStatus.CLOSED,
          closedById: userId,
          closingAmount,
          expectedAmount: expected,
          difference,
          closedAt: new Date(),
          notes: dto.notes ?? session.notes,
        },
        include: {
          cashRegister: true,
          openedBy: { select: { firstName: true, lastName: true } },
          closedBy: { select: { firstName: true, lastName: true } },
        },
      });

      await this.audit.log(
        {
          userId,
          action: 'CLOSE',
          entity: 'CashSession',
          entityId: sessionId,
          oldData: session,
          newData: updated,
        },
        tx,
      );

      if (!difference.isZero()) {
        await this.posting.postAutomaticEntry(
          tx,
          clinicId,
          userId,
          difference.isNegative() ? 'CASH_SHORTAGE' : 'CASH_OVERAGE',
          {
            description: `Cierre de caja ${session.cashRegister.name}`,
            reference: `Cierre ${session.id.slice(0, 8)}`,
            sourceType: 'CASH_SESSION_CLOSE',
            sourceId: session.id,
            amount: difference.abs(),
          },
        );
      }

      return {
        success: true,
        data: updated,
        summary: {
          expectedAmount: expected,
          closingAmount,
          difference,
        },
      };
    });
  }

  async report(clinicId: string, sessionId: string) {
    const session = await this.prisma.cashSession.findUnique({
      where: { id: sessionId },
      include: {
        cashRegister: true,
        openedBy: { select: { firstName: true, lastName: true } },
        closedBy: { select: { firstName: true, lastName: true } },
        payments: {
          include: {
            billing: {
              include: {
                patient: { select: { firstName: true, lastName: true } },
              },
            },
          },
        },
        paymentReceipts: {
          include: {
            patient: {
              select: { id: true, firstName: true, lastName: true, dni: true },
            },
            serviceOrder: { select: { id: true, orderNumber: true } },
            issuedBy: { select: { id: true, firstName: true, lastName: true } },
            voidedBy: { select: { id: true, firstName: true, lastName: true } },
          },
          orderBy: { issuedAt: 'asc' },
        },
        cashVouchers: {
          include: {
            createdBy: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
          orderBy: { issuedAt: 'asc' },
        },
      },
    });
    if (!session || session.cashRegister.clinicId !== clinicId) {
      throw new NotFoundException('Sesión no encontrada');
    }

    const issuedReceipts = session.paymentReceipts.filter(
      (receipt) => receipt.status === ReceiptStatus.ISSUED,
    );
    const issuedVouchers = session.cashVouchers.filter(
      (voucher) => voucher.status === ReceiptStatus.ISSUED,
    );

    const receiptsByMethod: Record<string, number> = {
      CASH: 0,
      CARD: 0,
      TRANSFER: 0,
      QR: 0,
      INSURANCE: 0,
      MIXED: 0,
    };
    const mixedBreakdown: Record<string, number> = {};
    for (const receipt of issuedReceipts) {
      receiptsByMethod[receipt.method] =
        (receiptsByMethod[receipt.method] ?? 0) + Number(receipt.amount);
      if (
        receipt.method === PaymentMethod.MIXED &&
        Array.isArray(receipt.paymentDetails)
      ) {
        for (const detail of receipt.paymentDetails as Array<
          Record<string, unknown>
        >) {
          const method = String(detail.method);
          const amount = Number(detail.amount);
          if (!Number.isFinite(amount)) continue;
          mixedBreakdown[method] = (mixedBreakdown[method] ?? 0) + amount;
        }
      }
    }

    const vouchersByType: Record<string, number> = {
      INCOME: 0,
      EXPENSE: 0,
      REFUND: 0,
    };
    for (const voucher of issuedVouchers) {
      vouchersByType[voucher.type] =
        (vouchersByType[voucher.type] ?? 0) + Number(voucher.amount);
    }

    const legacyByMethod: Record<string, number> = {};
    for (const payment of session.payments) {
      legacyByMethod[payment.method] =
        (legacyByMethod[payment.method] ?? 0) + Number(payment.amount);
    }

    const storedExpected = session.expectedAmount
      ? decimal(session.expectedAmount)
      : null;
    const cashExpected = storedExpected
      ? storedExpected
      : expectedCash(session);

    const summary = {
      opening: Number(session.openingAmount),
      receipts: {
        count: issuedReceipts.length,
        total: issuedReceipts.reduce(
          (sum, receipt) => sum + Number(receipt.amount),
          0,
        ),
        byMethod: receiptsByMethod,
        mixedBreakdown,
      },
      vouchers: {
        count: issuedVouchers.length,
        byType: vouchersByType,
      },
      legacyPayments: {
        count: session.payments.length,
        byMethod: legacyByMethod,
      },
      cashExpected: Number(cashExpected),
      expectedAmount: storedExpected ? Number(storedExpected) : null,
      closingAmount: session.closingAmount
        ? Number(session.closingAmount)
        : null,
      difference: session.difference ? Number(session.difference) : null,
      status: session.status,
    };

    return { success: true, data: { ...session, summary } };
  }

  async cashRegisters(clinicId: string) {
    const data = await this.prisma.cashRegister.findMany({
      where: { clinicId, isActive: true },
    });
    return { success: true, data };
  }

  private async lock(tx: Prisma.TransactionClient, key: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}), 0)`;
  }
}
