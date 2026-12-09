import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CashSessionStatus,
  DocumentSequenceType,
  Prisma,
  ReceiptStatus,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';
import { AccountingPostingService } from '../accounting/posting.service';
import {
  CreateCashVoucherDto,
  VoidCashVoucherDto,
} from './dto/cash-voucher.dto';

const decimal = (value: number | string | Prisma.Decimal): Prisma.Decimal =>
  value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);

const money = (value: Prisma.Decimal): Prisma.Decimal =>
  value.toDecimalPlaces(2);

const createdBySelect = {
  select: { id: true, firstName: true, lastName: true },
} satisfies Prisma.UserDefaultArgs;

@Injectable()
export class CashVouchersService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private sequences: DocumentSequenceService,
    private posting: AccountingPostingService,
  ) {}

  async list(clinicId: string, sessionId: string) {
    const session = await this.prisma.cashSession.findFirst({
      where: { id: sessionId, cashRegister: { clinicId } },
      select: { id: true },
    });
    if (!session) throw new NotFoundException('Sesión de caja no encontrada');

    const data = await this.prisma.cashVoucher.findMany({
      where: { cashSessionId: sessionId, clinicId },
      include: { createdBy: createdBySelect },
      orderBy: { issuedAt: 'desc' },
    });
    return { success: true, data };
  }

  async create(
    clinicId: string,
    userId: string,
    sessionId: string,
    dto: CreateCashVoucherDto,
  ) {
    const beneficiary = dto.beneficiary.trim();
    const concept = dto.concept.trim();
    if (!beneficiary || !concept) {
      throw new BadRequestException('Beneficiario y concepto son obligatorios');
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, `cash-session:${sessionId}`);

      const session = await tx.cashSession.findFirst({
        where: { id: sessionId, cashRegister: { clinicId } },
        select: { id: true, status: true },
      });
      if (!session) throw new NotFoundException('Sesión de caja no encontrada');
      if (session.status !== CashSessionStatus.OPEN) {
        throw new BadRequestException('La sesión de caja está cerrada');
      }

      const voucherNumber = await this.sequences.nextNumber(
        tx,
        clinicId,
        DocumentSequenceType.CASH_VOUCHER,
        'VAL',
      );

      const voucher = await tx.cashVoucher.create({
        data: {
          clinicId,
          cashSessionId: sessionId,
          createdById: userId,
          voucherNumber,
          type: dto.type,
          amount: money(decimal(dto.amount)),
          beneficiary,
          concept,
          reference: dto.reference,
          status: ReceiptStatus.ISSUED,
        },
        include: { createdBy: createdBySelect },
      });

      await this.audit.log(
        {
          userId,
          action: 'CREATE',
          entity: 'CashVoucher',
          entityId: voucher.id,
          newData: voucher,
        },
        tx,
      );

      const eventCode =
        voucher.type === 'INCOME'
          ? 'CASH_VOUCHER_INCOME'
          : voucher.type === 'REFUND'
            ? 'CASH_VOUCHER_REFUND'
            : 'CASH_VOUCHER_EXPENSE';
      const journalEntry = await this.posting.postAutomaticEntry(
        tx,
        clinicId,
        userId,
        eventCode,
        {
          description: `Vale ${voucher.voucherNumber}: ${voucher.concept}`,
          reference: voucher.voucherNumber,
          sourceType: 'CASH_VOUCHER',
          sourceId: voucher.id,
          amount: voucher.amount,
        },
      );

      const result = journalEntry
        ? await tx.cashVoucher.update({
            where: { id: voucher.id },
            data: { journalEntryId: journalEntry.id },
            include: { createdBy: createdBySelect },
          })
        : voucher;

      return { success: true, data: result };
    });
  }

  async voidVoucher(
    clinicId: string,
    userId: string,
    voucherId: string,
    dto: VoidCashVoucherDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const voucher = await tx.cashVoucher.findFirst({
        where: { id: voucherId, clinicId },
        include: {
          cashSession: { select: { id: true, status: true } },
        },
      });
      if (!voucher) throw new NotFoundException('Vale no encontrado');
      if (voucher.status === ReceiptStatus.VOIDED) {
        throw new BadRequestException('El vale ya está anulado');
      }
      if (voucher.cashSession.status !== CashSessionStatus.OPEN) {
        throw new BadRequestException(
          'No se puede anular un vale de una caja cerrada',
        );
      }

      await this.lock(tx, `cash-session:${voucher.cashSessionId}`);

      if (voucher.journalEntryId) {
        await this.posting.reverseAutomaticEntry(
          tx,
          clinicId,
          userId,
          voucher.journalEntryId,
          dto.reason,
        );
      }

      const updated = await tx.cashVoucher.update({
        where: { id: voucherId },
        data: {
          status: ReceiptStatus.VOIDED,
          voidReason: dto.reason,
        },
        include: { createdBy: createdBySelect },
      });

      await this.audit.log(
        {
          userId,
          action: 'CANCEL',
          entity: 'CashVoucher',
          entityId: voucherId,
          oldData: voucher,
          newData: updated,
        },
        tx,
      );

      return { success: true, data: updated };
    });
  }

  private async lock(tx: Prisma.TransactionClient, key: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}), 0)`;
  }
}
