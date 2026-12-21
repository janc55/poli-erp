import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  ReceivablePayableStatus,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { AccountingPostingService } from './posting.service';
import {
  CreatePayableDto,
  CreateReceivableDto,
  PayableQueryDto,
  PayPayableDto,
  PayReceivableDto,
  ReceivableQueryDto,
} from './dto/receivables.dto';
import { dateOnly, decimal, money } from './accounting.utils';

const effectiveStatus = <
  T extends {
    status: ReceivablePayableStatus;
    dueDate: Date;
    balance: Prisma.Decimal;
  },
>(
  record: T,
): T => {
  if (
    (record.status === ReceivablePayableStatus.OPEN ||
      record.status === ReceivablePayableStatus.PARTIAL) &&
    record.dueDate < dateOnly(new Date()) &&
    decimal(record.balance).gt(0)
  ) {
    return { ...record, status: ReceivablePayableStatus.OVERDUE };
  }
  return record;
};

const receivableInclude = {
  patient: { select: { id: true, firstName: true, lastName: true } },
  insuranceProvider: { select: { id: true, name: true } },
  serviceOrder: { select: { id: true, orderNumber: true } },
} satisfies Prisma.AccountsReceivableInclude;

const payableInclude = {
  supplier: { select: { id: true, name: true } },
  doctor: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.AccountsPayableInclude;

@Injectable()
export class ReceivablesService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private posting: AccountingPostingService,
  ) {}

  async findAll(clinicId: string, query: ReceivableQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const today = dateOnly(new Date());

    const where: Prisma.AccountsReceivableWhereInput = {
      clinicId,
      ...(query.patientId && { patientId: query.patientId }),
      ...(query.insuranceProviderId && {
        insuranceProviderId: query.insuranceProviderId,
      }),
      ...(query.status === ReceivablePayableStatus.OVERDUE
        ? {
            status: {
              in: [
                ReceivablePayableStatus.OPEN,
                ReceivablePayableStatus.PARTIAL,
              ],
            },
            dueDate: { lt: today },
            balance: { gt: 0 },
          }
        : query.status
          ? { status: query.status }
          : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.accountsReceivable.findMany({
        where,
        skip,
        take: limit,
        include: receivableInclude,
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
      }),
      this.prisma.accountsReceivable.count({ where }),
    ]);

    return {
      success: true,
      data: data.map((record) => effectiveStatus(record)),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async create(
    clinicId: string,
    userId: string,
    dto: CreateReceivableDto,
  ) {
    if (dto.patientId) {
      const patient = await this.prisma.patient.findFirst({
        where: { id: dto.patientId, clinicId },
        select: { id: true },
      });
      if (!patient) throw new NotFoundException('Paciente no encontrado');
    }
    if (dto.insuranceProviderId) {
      const provider = await this.prisma.insuranceProvider.findFirst({
        where: { id: dto.insuranceProviderId, clinicId },
        select: { id: true },
      });
      if (!provider) {
        throw new NotFoundException('Aseguradora no encontrada');
      }
    }
    if (dto.serviceOrderId) {
      const order = await this.prisma.serviceOrder.findFirst({
        where: { id: dto.serviceOrderId, clinicId },
        select: { id: true },
      });
      if (!order) throw new NotFoundException('Orden de servicio no encontrada');
    }

    const amount = money(decimal(dto.originalAmount));
    const record = await this.prisma.accountsReceivable.create({
      data: {
        clinicId,
        patientId: dto.patientId,
        insuranceProviderId: dto.insuranceProviderId,
        serviceOrderId: dto.serviceOrderId,
        documentNumber: dto.documentNumber,
        issueDate: dateOnly(dto.issueDate),
        dueDate: dateOnly(dto.dueDate),
        originalAmount: amount,
        paidAmount: decimal(0),
        balance: amount,
        status: ReceivablePayableStatus.OPEN,
        notes: dto.notes,
      },
      include: receivableInclude,
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'AccountsReceivable',
      entityId: record.id,
      newData: record,
    });

    return { success: true, data: record };
  }

  async pay(
    clinicId: string,
    userId: string,
    id: string,
    dto: PayReceivableDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`receivable:${id}`}), 0)`;
      const record = await tx.accountsReceivable.findFirst({
        where: { id, clinicId },
      });
      if (!record) {
        throw new NotFoundException('Cuenta por cobrar no encontrada');
      }
      if (record.status === ReceivablePayableStatus.CANCELLED) {
        throw new BadRequestException('La cuenta está cancelada');
      }
      const amount = money(decimal(dto.amount));
      const balance = money(decimal(record.balance));
      if (amount.lte(0)) {
        throw new BadRequestException('El importe debe ser mayor a cero');
      }
      if (amount.gt(balance)) {
        throw new BadRequestException('El pago supera el saldo pendiente');
      }

      const paidAmount = money(decimal(record.paidAmount).plus(amount));
      const newBalance = money(balance.minus(amount));
      const status = newBalance.isZero()
        ? ReceivablePayableStatus.PAID
        : ReceivablePayableStatus.PARTIAL;

      const updated = await tx.accountsReceivable.update({
        where: { id },
        data: { paidAmount, balance: newBalance, status },
        include: receivableInclude,
      });

      await this.audit.log(
        {
          userId,
          action: 'UPDATE',
          entity: 'AccountsReceivable',
          entityId: id,
          oldData: record,
          newData: { ...updated, payment: dto },
        },
        tx,
      );

      const bankPayment =
        dto.method === 'QR' ||
        dto.method === 'CARD' ||
        dto.method === 'TRANSFER';
      await this.posting.postAutomaticEntry(
        tx,
        clinicId,
        userId,
        bankPayment ? 'RECEIVABLE_PAYMENT_BANK' : 'RECEIVABLE_PAYMENT_CASH',
        {
          description: `Pago CxC ${record.documentNumber}`,
          reference: dto.reference,
          sourceType: 'RECEIVABLE_PAYMENT',
          sourceId: `${id}:${dto.paidAt ?? new Date().toISOString()}`,
          amount,
        },
      );

      return { success: true, data: updated };
    });
  }
}

@Injectable()
export class PayablesService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private posting: AccountingPostingService,
  ) {}

  async findAll(clinicId: string, query: PayableQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const today = dateOnly(new Date());

    const where: Prisma.AccountsPayableWhereInput = {
      clinicId,
      ...(query.supplierId && { supplierId: query.supplierId }),
      ...(query.doctorId && { doctorId: query.doctorId }),
      ...(query.status === ReceivablePayableStatus.OVERDUE
        ? {
            status: {
              in: [
                ReceivablePayableStatus.OPEN,
                ReceivablePayableStatus.PARTIAL,
              ],
            },
            dueDate: { lt: today },
            balance: { gt: 0 },
          }
        : query.status
          ? { status: query.status }
          : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.accountsPayable.findMany({
        where,
        skip,
        take: limit,
        include: payableInclude,
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
      }),
      this.prisma.accountsPayable.count({ where }),
    ]);

    return {
      success: true,
      data: data.map((record) => effectiveStatus(record)),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async create(clinicId: string, userId: string, dto: CreatePayableDto) {
    if (dto.supplierId) {
      const supplier = await this.prisma.supplier.findFirst({
        where: { id: dto.supplierId, clinicId },
        select: { id: true },
      });
      if (!supplier) throw new NotFoundException('Proveedor no encontrado');
    }
    if (dto.doctorId) {
      const doctor = await this.prisma.user.findFirst({
        where: { id: dto.doctorId, clinicId },
        select: { id: true },
      });
      if (!doctor) throw new NotFoundException('Médico no encontrado');
    }

    const amount = money(decimal(dto.originalAmount));
    const record = await this.prisma.accountsPayable.create({
      data: {
        clinicId,
        supplierId: dto.supplierId,
        doctorId: dto.doctorId,
        documentNumber: dto.documentNumber,
        issueDate: dateOnly(dto.issueDate),
        dueDate: dateOnly(dto.dueDate),
        originalAmount: amount,
        paidAmount: decimal(0),
        balance: amount,
        status: ReceivablePayableStatus.OPEN,
        notes: dto.notes,
      },
      include: payableInclude,
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'AccountsPayable',
      entityId: record.id,
      newData: record,
    });

    return { success: true, data: record };
  }

  async pay(
    clinicId: string,
    userId: string,
    id: string,
    dto: PayPayableDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payable:${id}`}), 0)`;
      const record = await tx.accountsPayable.findFirst({
        where: { id, clinicId },
      });
      if (!record) throw new NotFoundException('Cuenta por pagar no encontrada');
      if (record.status === ReceivablePayableStatus.CANCELLED) {
        throw new BadRequestException('La cuenta está cancelada');
      }
      const amount = money(decimal(dto.amount));
      const balance = money(decimal(record.balance));
      if (amount.lte(0)) {
        throw new BadRequestException('El importe debe ser mayor a cero');
      }
      if (amount.gt(balance)) {
        throw new BadRequestException('El pago supera el saldo pendiente');
      }

      const paidAmount = money(decimal(record.paidAmount).plus(amount));
      const newBalance = money(balance.minus(amount));
      const status = newBalance.isZero()
        ? ReceivablePayableStatus.PAID
        : ReceivablePayableStatus.PARTIAL;

      const updated = await tx.accountsPayable.update({
        where: { id },
        data: { paidAmount, balance: newBalance, status },
        include: payableInclude,
      });

      await this.audit.log(
        {
          userId,
          action: 'UPDATE',
          entity: 'AccountsPayable',
          entityId: id,
          oldData: record,
          newData: { ...updated, payment: dto },
        },
        tx,
      );

      const bankPayment =
        dto.method === 'QR' ||
        dto.method === 'CARD' ||
        dto.method === 'TRANSFER';
      await this.posting.postAutomaticEntry(
        tx,
        clinicId,
        userId,
        bankPayment ? 'PAYABLE_PAYMENT_BANK' : 'PAYABLE_PAYMENT_CASH',
        {
          description: `Pago CxP ${record.documentNumber}`,
          reference: dto.reference,
          sourceType: 'PAYABLE_PAYMENT',
          sourceId: `${id}:${dto.paidAt ?? new Date().toISOString()}`,
          amount,
        },
      );

      return { success: true, data: updated };
    });
  }
}
