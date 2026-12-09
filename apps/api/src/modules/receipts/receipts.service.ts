import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountingEventCode,
  CashSessionStatus,
  CashVoucherType,
  DocumentSequenceType,
  JournalSourceType,
  PaymentMethod,
  Prisma,
  ReceiptStatus,
  ServiceOrderStatus,
  VoucherCategory,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';
import { AccountingPostingService } from '../accounting/posting.service';
import { dateOnly } from '../accounting/accounting.utils';
import {
  CreateReceiptDto,
  ReceiptQueryDto,
  VoidReceiptDto,
} from './dto/receipt.dto';

const decimal = (value: number | string | Prisma.Decimal): Prisma.Decimal =>
  value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);

const money = (value: Prisma.Decimal): Prisma.Decimal =>
  value.toDecimalPlaces(2);

const receiptInclude = {
  patient: {
    select: { id: true, firstName: true, lastName: true, dni: true },
  },
  serviceOrder: { select: { id: true, orderNumber: true, status: true } },
  cashSession: {
    select: {
      id: true,
      status: true,
      cashRegister: { select: { id: true, name: true } },
    },
  },
  issuedBy: {
    select: { id: true, firstName: true, lastName: true },
  },
  voidedBy: {
    select: { id: true, firstName: true, lastName: true },
  },
} satisfies Prisma.PaymentReceiptInclude;

@Injectable()
export class ReceiptsService {
  private readonly logger = new Logger('Receipts');

  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private sequences: DocumentSequenceService,
    private posting: AccountingPostingService,
  ) {}

  async findAll(clinicId: string, query: ReceiptQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PaymentReceiptWhereInput = {
      clinicId,
      ...(query.status && { status: query.status }),
      ...(query.method && { method: query.method }),
      ...(query.patientId && { patientId: query.patientId }),
      ...(query.serviceOrderId && { serviceOrderId: query.serviceOrderId }),
      ...(query.search && {
        OR: [
          { receiptNumber: { contains: query.search, mode: 'insensitive' } },
          { concept: { contains: query.search, mode: 'insensitive' } },
          {
            patient: {
              firstName: { contains: query.search, mode: 'insensitive' },
            },
          },
          {
            patient: {
              lastName: { contains: query.search, mode: 'insensitive' },
            },
          },
          { patient: { dni: { contains: query.search } } },
        ],
      }),
      ...((query.startDate || query.endDate) && {
        issuedAt: {
          ...(query.startDate && { gte: new Date(query.startDate) }),
          ...(query.endDate && { lte: new Date(query.endDate) }),
        },
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.paymentReceipt.findMany({
        where,
        skip,
        take: limit,
        include: receiptInclude,
        orderBy: { issuedAt: 'desc' },
      }),
      this.prisma.paymentReceipt.count({ where }),
    ]);

    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(clinicId: string, id: string) {
    const receipt = await this.prisma.paymentReceipt.findFirst({
      where: { id, clinicId },
      include: receiptInclude,
    });
    if (!receipt) throw new NotFoundException('Recibo no encontrado');
    return { success: true, data: receipt };
  }

  async create(clinicId: string, userId: string, dto: CreateReceiptDto) {
    const amount = money(decimal(dto.amount));
    if (amount.lte(0)) {
      throw new BadRequestException('El monto del recibo debe ser mayor a cero');
    }

    const details = dto.paymentDetails ?? [];
    if (dto.method === PaymentMethod.MIXED) {
      if (details.length === 0) {
        throw new BadRequestException(
          'Los pagos mixtos requieren el desglose de métodos',
        );
      }
      if (details.some((detail) => detail.method === PaymentMethod.MIXED)) {
        throw new BadRequestException(
          'El desglose no puede contener el método MIXED',
        );
      }
      const detailsTotal = money(
        details.reduce(
          (sum, detail) => sum.plus(decimal(detail.amount)),
          decimal(0),
        ),
      );
      if (!detailsTotal.eq(amount)) {
        throw new BadRequestException(
          'La suma del desglose debe coincidir exactamente con el monto del recibo',
        );
      }
    } else if (details.length > 0) {
      throw new BadRequestException(
        'Solo los pagos MIXED aceptan desglose de métodos',
      );
    }

    const requiresCash =
      dto.method === PaymentMethod.CASH ||
      (dto.method === PaymentMethod.MIXED &&
        details.some((detail) => detail.method === PaymentMethod.CASH));

    const cashRequired =
      dto.method === PaymentMethod.CASH
        ? amount
        : money(
            details
              .filter((detail) => detail.method === PaymentMethod.CASH)
              .reduce(
                (sum, detail) => sum.plus(decimal(detail.amount)),
                decimal(0),
              ),
          );

    const received =
      dto.receivedAmount !== undefined
        ? money(decimal(dto.receivedAmount))
        : null;
    if (received !== null) {
      if (!requiresCash) {
        throw new BadRequestException(
          'El monto recibido solo aplica a pagos con efectivo',
        );
      }
      if (received.lt(cashRequired)) {
        throw new BadRequestException(
          'El monto recibido no puede ser menor al efectivo requerido',
        );
      }
    }
    const change =
      received !== null ? money(received.minus(cashRequired)) : null;

    return this.prisma.$transaction(async (tx) => {
      let order: {
        id: string;
        patientId: string;
        orderNumber: string;
        balance: Prisma.Decimal;
        status: ServiceOrderStatus;
        isActive: boolean;
      } | null = null;

      if (dto.serviceOrderId) {
        await this.lock(tx, `service-order:${dto.serviceOrderId}`);
        order = await tx.serviceOrder.findFirst({
          where: { id: dto.serviceOrderId, clinicId },
          select: {
            id: true,
            patientId: true,
            orderNumber: true,
            balance: true,
            status: true,
            isActive: true,
          },
        });
        if (!order) throw new NotFoundException('Orden de servicio no encontrada');
        if (!order.isActive || order.status === ServiceOrderStatus.CANCELLED) {
          throw new BadRequestException(
            'No se puede cobrar una orden cancelada',
          );
        }
        if (amount.gt(decimal(order.balance))) {
          throw new BadRequestException(
            'El monto del recibo supera el saldo de la orden',
          );
        }
        if (dto.patientId && dto.patientId !== order.patientId) {
          throw new BadRequestException(
            'La orden de servicio no pertenece al paciente indicado',
          );
        }
      }

      const patientId = order?.patientId ?? dto.patientId;
      if (!patientId) {
        throw new BadRequestException(
          'Debe indicar el paciente o una orden de servicio',
        );
      }

      const patient = await tx.patient.findFirst({
        where: { id: patientId, clinicId, isActive: true },
        select: { id: true },
      });
      if (!patient) throw new NotFoundException('Paciente no encontrado');

      let cashSessionId: string | null = dto.cashSessionId ?? null;
      if (cashSessionId) {
        await this.lock(tx, `cash-session:${cashSessionId}`);
      } else if (requiresCash) {
        const candidate = await tx.cashSession.findFirst({
          where: {
            status: CashSessionStatus.OPEN,
            cashRegister: { clinicId },
          },
          orderBy: { openedAt: 'desc' },
          select: { id: true },
        });
        if (!candidate) {
          throw new BadRequestException(
            'Debe abrir una caja para cobrar en efectivo',
          );
        }
        cashSessionId = candidate.id;
        await this.lock(tx, `cash-session:${cashSessionId}`);
      }

      let cashSession: {
        id: string;
        status: CashSessionStatus;
      } | null = null;
      if (cashSessionId) {
        cashSession = await tx.cashSession.findFirst({
          where: {
            id: cashSessionId,
            cashRegister: { clinicId },
          },
          select: { id: true, status: true },
        });
        if (!cashSession) {
          throw new NotFoundException('Sesión de caja no encontrada');
        }
        if (cashSession.status !== CashSessionStatus.OPEN) {
          throw new BadRequestException('La sesión de caja está cerrada');
        }
      }

      const clinic = await tx.clinic.findUnique({
        where: { id: clinicId },
        select: { currency: true },
      });

      const receiptNumber = await this.sequences.nextNumber(
        tx,
        clinicId,
        DocumentSequenceType.RECEIPT,
        'REC',
      );

      let receipt = await tx.paymentReceipt.create({
        data: {
          clinicId,
          patientId,
          serviceOrderId: order?.id ?? null,
          cashSessionId: cashSession?.id ?? null,
          issuedById: userId,
          receiptNumber,
          currency: clinic?.currency ?? 'BOB',
          amount,
          receivedAmount: received,
          changeAmount: change,
          method: dto.method,
          paymentDetails: details.length
            ? (details.map((detail) => ({
                method: detail.method,
                amount: money(decimal(detail.amount)).toNumber(),
                ...(detail.reference && { reference: detail.reference }),
              })) as Prisma.InputJsonValue)
            : undefined,
          reference: dto.reference,
          concept:
            dto.concept?.trim() ||
            (order
              ? `Cobro de orden ${order.orderNumber}`
              : 'Cobro de servicios'),
          status: ReceiptStatus.ISSUED,
        },
        include: receiptInclude,
      });

      const updatedOrder = order
        ? await this.recalculateOrder(tx, order.id)
        : null;

      await this.audit.log(
        {
          userId,
          action: 'CREATE',
          entity: 'PaymentReceipt',
          entityId: receipt.id,
          newData: receipt,
        },
        tx,
      );

      const journalEntry = await this.postReceiptEntry(
        tx,
        clinicId,
        userId,
        receipt,
        details,
      );
      if (journalEntry) {
        receipt = await tx.paymentReceipt.update({
          where: { id: receipt.id },
          data: { journalEntryId: journalEntry.id },
          include: receiptInclude,
        });
      }

      await this.createInsuranceReceivable(
        tx,
        clinicId,
        userId,
        receipt,
        details,
        patientId,
        order?.id ?? null,
      );

      return { success: true, data: receipt, order: updatedOrder };
    });
  }

  async voidReceipt(
    clinicId: string,
    userId: string,
    id: string,
    dto: VoidReceiptDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const receipt = await tx.paymentReceipt.findFirst({
        where: { id, clinicId },
        include: {
          patient: { select: { firstName: true, lastName: true } },
          cashSession: { select: { id: true, status: true } },
          serviceOrder: { select: { id: true, orderNumber: true } },
        },
      });
      if (!receipt) throw new NotFoundException('Recibo no encontrado');
      if (receipt.status === ReceiptStatus.VOIDED) {
        throw new BadRequestException('El recibo ya está anulado');
      }

      if (receipt.serviceOrderId) {
        await this.lock(tx, `service-order:${receipt.serviceOrderId}`);
      }

      if (receipt.journalEntryId) {
        await this.posting.reverseAutomaticEntry(
          tx,
          clinicId,
          userId,
          receipt.journalEntryId,
          dto.reason,
        );
      }

      const updated = await tx.paymentReceipt.update({
        where: { id },
        data: {
          status: ReceiptStatus.VOIDED,
          voidReason: dto.reason,
          voidedById: userId,
          voidedAt: new Date(),
        },
        include: receiptInclude,
      });

      let refundVoucher = null;
      if (
        receipt.cashSession &&
        receipt.cashSession.status === CashSessionStatus.CLOSED
      ) {
        const openSession = await tx.cashSession.findFirst({
          where: {
            status: CashSessionStatus.OPEN,
            cashRegister: { clinicId },
          },
          orderBy: { openedAt: 'desc' },
          select: { id: true, status: true },
        });
        if (!openSession) {
          throw new BadRequestException(
            'Debe abrir una caja para registrar la devolución del recibo',
          );
        }
        await this.lock(tx, `cash-session:${openSession.id}`);
        const current = await tx.cashSession.findFirst({
          where: { id: openSession.id, status: CashSessionStatus.OPEN },
          select: { id: true },
        });
        if (!current) {
          throw new BadRequestException(
            'La caja de devolución ya no está abierta',
          );
        }

        const voucherNumber = await this.sequences.nextNumber(
          tx,
          clinicId,
          DocumentSequenceType.CASH_VOUCHER,
          'VAL',
        );
        refundVoucher = await tx.cashVoucher.create({
          data: {
            clinicId,
            cashSessionId: current.id,
            createdById: userId,
            voucherNumber,
            type: CashVoucherType.REFUND,
            amount: receipt.amount,
            beneficiary: `${receipt.patient.firstName} ${receipt.patient.lastName}`,
            concept: `Devolución recibo ${receipt.receiptNumber}`,
            reference: receipt.id,
            status: ReceiptStatus.ISSUED,
          },
        });

        await this.audit.log(
          {
            userId,
            action: 'CREATE',
            entity: 'CashVoucher',
            entityId: refundVoucher.id,
            newData: refundVoucher,
          },
          tx,
        );
      }

      const order = receipt.serviceOrderId
        ? await this.recalculateOrder(tx, receipt.serviceOrderId)
        : null;

      await this.audit.log(
        {
          userId,
          action: 'CANCEL',
          entity: 'PaymentReceipt',
          entityId: id,
          oldData: receipt,
          newData: updated,
        },
        tx,
      );

      return { success: true, data: updated, refundVoucher, order };
    });
  }

  private async recalculateOrder(
    tx: Prisma.TransactionClient,
    orderId: string,
  ) {
    const order = await tx.serviceOrder.findUnique({
      where: { id: orderId },
      select: { id: true, patientPayable: true, status: true },
    });
    if (!order || order.status === ServiceOrderStatus.CANCELLED) return null;

    const aggregate = await tx.paymentReceipt.aggregate({
      where: { serviceOrderId: orderId, status: ReceiptStatus.ISSUED },
      _sum: { amount: true },
    });
    const paidAmount = money(decimal(aggregate._sum.amount ?? 0));

    let balance = decimal(order.patientPayable).minus(paidAmount);
    if (balance.isNegative()) balance = decimal(0);
    balance = money(balance);

    const status = balance.isZero()
      ? ServiceOrderStatus.PAID
      : paidAmount.gt(0)
        ? ServiceOrderStatus.PARTIALLY_PAID
        : ServiceOrderStatus.PENDING_PAYMENT;

    return tx.serviceOrder.update({
      where: { id: orderId },
      data: { paidAmount, balance, status },
    });
  }

  private async postReceiptEntry(
    tx: Prisma.TransactionClient,
    clinicId: string,
    userId: string,
    receipt: {
      id: string;
      receiptNumber: string;
      amount: Prisma.Decimal;
      method: PaymentMethod;
    },
    details: Array<{ method: PaymentMethod; amount: number }>,
  ) {
    const eventByMethod: Record<string, AccountingEventCode> = {
      CASH: AccountingEventCode.RECEIPT_CASH,
      QR: AccountingEventCode.RECEIPT_BANK_QR_CARD,
      CARD: AccountingEventCode.RECEIPT_BANK_QR_CARD,
      TRANSFER: AccountingEventCode.RECEIPT_BANK_QR_CARD,
      INSURANCE: AccountingEventCode.RECEIPT_INSURANCE,
    };

    let lines:
      | Array<{ accountId: string; debit?: Prisma.Decimal }>
      | undefined;
    let eventCode =
      eventByMethod[receipt.method] ?? AccountingEventCode.RECEIPT_CASH;

    if (receipt.method === PaymentMethod.MIXED) {
      const mappings = await tx.accountingMapping.findMany({
        where: {
          clinicId,
          isActive: true,
          eventCode: {
            in: [
              AccountingEventCode.RECEIPT_CASH,
              AccountingEventCode.RECEIPT_BANK_QR_CARD,
              AccountingEventCode.RECEIPT_INSURANCE,
            ],
          },
        },
      });
      const byEvent = new Map(
        mappings.map((mapping) => [mapping.eventCode, mapping]),
      );
      const cash = byEvent.get(AccountingEventCode.RECEIPT_CASH);
      const bank = byEvent.get(AccountingEventCode.RECEIPT_BANK_QR_CARD);
      const insurance = byEvent.get(AccountingEventCode.RECEIPT_INSURANCE);
      if (!cash || !bank || !insurance) {
        this.logger.warn(
          `No se pudo contabilizar el recibo mixto ${receipt.receiptNumber}: faltan mapeos`,
        );
        return null;
      }

      lines = [];
      let creditAccountId = cash.creditAccountId;
      for (const detail of details) {
        const mapping =
          detail.method === PaymentMethod.CASH
            ? cash
            : detail.method === PaymentMethod.INSURANCE
              ? insurance
              : bank;
        lines.push({
          accountId: mapping.debitAccountId,
          debit: decimal(detail.amount),
        });
        creditAccountId = mapping.creditAccountId;
      }
      if (lines.length === 0) return null;
      lines.push({
        accountId: creditAccountId,
        debit: undefined,
      });
      // La última línea es el Haber por el total del recibo.
      const creditLine = lines.pop();
      if (!creditLine) return null;
      eventCode = AccountingEventCode.RECEIPT_CASH;
      return this.posting.postAutomaticEntry(tx, clinicId, userId, eventCode, {
        description: `Cobro recibo ${receipt.receiptNumber}`,
        reference: receipt.receiptNumber,
        sourceType: JournalSourceType.PAYMENT_RECEIPT,
        sourceId: receipt.id,
        amount: receipt.amount,
        category: VoucherCategory.INCOME,
        lines: [
          ...lines.map((line) => ({
            accountId: line.accountId,
            debit: line.debit,
          })),
          { accountId: creditLine.accountId, credit: receipt.amount },
        ],
      });
    }

    return this.posting.postAutomaticEntry(tx, clinicId, userId, eventCode, {
      description: `Cobro recibo ${receipt.receiptNumber}`,
      reference: receipt.receiptNumber,
      sourceType: JournalSourceType.PAYMENT_RECEIPT,
      sourceId: receipt.id,
      amount: receipt.amount,
    });
  }

  private async createInsuranceReceivable(
    tx: Prisma.TransactionClient,
    clinicId: string,
    userId: string,
    receipt: {
      id: string;
      receiptNumber: string;
      amount: Prisma.Decimal;
      method: PaymentMethod;
      paymentDetails: Prisma.JsonValue | null;
    },
    details: Array<{ method: PaymentMethod; amount: number }>,
    patientId: string,
    serviceOrderId: string | null,
  ) {
    let insuranceAmount = decimal(0);
    if (receipt.method === PaymentMethod.INSURANCE) {
      insuranceAmount = decimal(receipt.amount);
    } else if (
      receipt.method === PaymentMethod.MIXED &&
      Array.isArray(receipt.paymentDetails)
    ) {
      insuranceAmount = decimal(
        details
          .filter((detail) => detail.method === PaymentMethod.INSURANCE)
          .reduce((sum, detail) => sum + detail.amount, 0),
      );
    }
    insuranceAmount = money(insuranceAmount);
    if (insuranceAmount.lte(0)) return null;

    const patientInsurance = await tx.patientInsurance.findFirst({
      where: {
        patientId,
        isActive: true,
        insuranceProvider: { clinicId, isActive: true },
      },
      select: { insuranceProviderId: true },
    });
    if (!patientInsurance) {
      this.logger.warn(
        `Recibo ${receipt.receiptNumber} con seguro sin aseguradora asociada al paciente`,
      );
      return null;
    }

    const issueDate = dateOnly(new Date());
    const dueDate = new Date(issueDate);
    dueDate.setUTCDate(dueDate.getUTCDate() + 30);

    const receivable = await tx.accountsReceivable.create({
      data: {
        clinicId,
        patientId,
        insuranceProviderId: patientInsurance.insuranceProviderId,
        serviceOrderId,
        documentNumber: `CXC-${receipt.receiptNumber}`,
        issueDate,
        dueDate,
        originalAmount: insuranceAmount,
        paidAmount: decimal(0),
        balance: insuranceAmount,
        status: 'OPEN',
      },
    });

    await this.audit.log(
      {
        userId,
        action: 'CREATE',
        entity: 'AccountsReceivable',
        entityId: receivable.id,
        newData: receivable,
      },
      tx,
    );

    return receivable;
  }

  private async lock(tx: Prisma.TransactionClient, key: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}), 0)`;
  }
}
