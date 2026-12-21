import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AccountingEventCode,
  JournalEntryStatus,
  JournalSourceType,
  Prisma,
  VoucherCategory,
} from '@poli-erp/database';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';
import {
  dateOnly,
  findOpenPeriod,
  nextEntryNumber,
  normalizeJournalLines,
} from './accounting.utils';

export interface PostingLine {
  accountId?: string;
  accountCode?: string;
  debit?: number | string | Prisma.Decimal;
  credit?: number | string | Prisma.Decimal;
  description?: string;
  costCenterId?: string;
}

export interface PostingPayload {
  entryDate?: Date | string;
  description: string;
  reference?: string;
  sourceType: JournalSourceType;
  sourceId: string;
  amount?: number | string | Prisma.Decimal;
  lines?: PostingLine[];
  category?: VoucherCategory;
  costCenterId?: string;
}

const categoryForEvent = (
  eventCode: AccountingEventCode,
): VoucherCategory => {
  switch (eventCode) {
    case AccountingEventCode.RECEIPT_CASH:
    case AccountingEventCode.RECEIPT_BANK_QR_CARD:
    case AccountingEventCode.RECEIPT_INSURANCE:
    case AccountingEventCode.CASH_VOUCHER_INCOME:
    case AccountingEventCode.RECEIVABLE_PAYMENT_CASH:
    case AccountingEventCode.RECEIVABLE_PAYMENT_BANK:
      return VoucherCategory.INCOME;
    case AccountingEventCode.CASH_VOUCHER_EXPENSE:
    case AccountingEventCode.CASH_VOUCHER_REFUND:
    case AccountingEventCode.PAYABLE_PAYMENT_CASH:
    case AccountingEventCode.PAYABLE_PAYMENT_BANK:
      return VoucherCategory.EXPENSE;
    default:
      return VoucherCategory.TRANSFER;
  }
};

/**
 * Genera asientos automáticos dentro de la transacción de la operación origen.
 * Es idempotente por `sourceType + sourceId`.
 */
@Injectable()
export class AccountingPostingService {
  private readonly logger = new Logger('AccountingPosting');

  constructor(
    private audit: AuditService,
    private sequences: DocumentSequenceService,
    private config: ConfigService,
  ) {}

  async postAutomaticEntry(
    tx: Prisma.TransactionClient,
    clinicId: string,
    actorId: string,
    eventCode: AccountingEventCode | null,
    payload: PostingPayload,
  ) {
    const existing = await tx.journalEntry.findFirst({
      where: {
        clinicId,
        sourceType: payload.sourceType,
        sourceId: payload.sourceId,
      },
      include: { lines: true },
    });
    if (existing) return existing;

    const entryDate = dateOnly(payload.entryDate ?? new Date());
    const period = await findOpenPeriod(tx, clinicId, entryDate);

    let rawLines: PostingLine[] = payload.lines ?? [];
    if (rawLines.length === 0) {
      if (!eventCode) {
        throw new BadRequestException(
          'Se requiere un evento contable cuando el asiento no define líneas',
        );
      }
      const mapping = await tx.accountingMapping.findUnique({
        where: { clinicId_eventCode: { clinicId, eventCode } },
      });
      if (!mapping || !mapping.isActive) {
        const message = `No existe un mapeo contable activo para ${eventCode}`;
        if (this.config.get<string>('NODE_ENV') === 'production') {
          throw new BadRequestException(message);
        }
        this.logger.warn(`${message}; se omite el asiento en desarrollo`);
        return null;
      }
      const amount = new Prisma.Decimal(payload.amount ?? 0);
      if (amount.lte(0)) {
        throw new BadRequestException('El importe del asiento debe ser positivo');
      }
      rawLines = [
        {
          accountId: mapping.debitAccountId,
          debit: amount,
          description: payload.description,
          costCenterId: payload.costCenterId,
        },
        {
          accountId: mapping.creditAccountId,
          credit: amount,
          description: payload.description,
          costCenterId: payload.costCenterId,
        },
      ];
    }

    const resolved: Array<{
      accountId: string;
      costCenterId?: string;
      description?: string;
      debit?: number | string | Prisma.Decimal;
      credit?: number | string | Prisma.Decimal;
    }> = [];

    const codes = [
      ...new Set(
        rawLines
          .map((line) => line.accountCode)
          .filter((code): code is string => Boolean(code)),
      ),
    ];
    const codeMap = new Map<string, string>();
    if (codes.length > 0) {
      const accounts = await tx.account.findMany({
        where: { clinicId, code: { in: codes } },
        select: { id: true, code: true },
      });
      for (const account of accounts) codeMap.set(account.code, account.id);
    }

    for (const line of rawLines) {
      const accountId =
        line.accountId ?? (line.accountCode ? codeMap.get(line.accountCode) : undefined);
      if (!accountId) {
        throw new BadRequestException(
          `Cuenta contable no encontrada para ${line.accountCode ?? line.accountId}`,
        );
      }
      resolved.push({
        accountId,
        costCenterId: line.costCenterId ?? payload.costCenterId,
        description: line.description ?? payload.description,
        debit: line.debit,
        credit: line.credit,
      });
    }

    const normalized = await normalizeJournalLines(tx, clinicId, resolved);
    const category =
      payload.category ??
      (eventCode ? categoryForEvent(eventCode) : VoucherCategory.TRANSFER);
    const entryNumber = await nextEntryNumber(
      tx,
      this.sequences,
      clinicId,
      category,
    );

    const entry = await tx.journalEntry.create({
      data: {
        clinicId,
        fiscalPeriodId: period.id,
        entryNumber,
        category,
        entryDate,
        description: payload.description,
        reference: payload.reference,
        sourceType: payload.sourceType,
        sourceId: payload.sourceId,
        status: JournalEntryStatus.POSTED,
        totalDebit: normalized.totalDebit,
        totalCredit: normalized.totalCredit,
        createdById: actorId,
        postedById: actorId,
        postedAt: new Date(),
        lines: {
          create: normalized.lines.map((line, index) => ({
            lineNumber: index + 1,
            accountId: line.accountId,
            costCenterId: line.costCenterId,
            description: line.description,
            debit: line.debit,
            credit: line.credit,
          })),
        },
      },
      include: { lines: true },
    });

    await this.audit.log(
      {
        userId: actorId,
        action: 'CREATE',
        entity: 'JournalEntry',
        entityId: entry.id,
        newData: entry,
      },
      tx,
    );

    return entry;
  }

  /**
   * Reversa un asiento automático existente. Es idempotente: si ya está
   * revertido (o no existe) devuelve null.
   */
  async reverseAutomaticEntry(
    tx: Prisma.TransactionClient,
    clinicId: string,
    actorId: string,
    entryId: string,
    reason: string,
  ) {
    const entry = await tx.journalEntry.findFirst({
      where: { id: entryId, clinicId },
      include: { lines: true },
    });
    if (!entry) return null;
    if (
      entry.status !== JournalEntryStatus.POSTED ||
      entry.reversedEntryId
    ) {
      return null;
    }

    const entryDate = dateOnly(new Date());
    const period = await findOpenPeriod(tx, clinicId, entryDate);
    const normalized = await normalizeJournalLines(
      tx,
      clinicId,
      entry.lines.map((line) => ({
        accountId: line.accountId,
        costCenterId: line.costCenterId ?? undefined,
        description: line.description ?? undefined,
        debit: line.credit,
        credit: line.debit,
      })),
    );
    const entryNumber = await nextEntryNumber(
      tx,
      this.sequences,
      clinicId,
      VoucherCategory.TRANSFER,
    );

    const reversal = await tx.journalEntry.create({
      data: {
        clinicId,
        fiscalPeriodId: period.id,
        entryNumber,
        category: VoucherCategory.TRANSFER,
        entryDate,
        description: `Reversión de ${entry.entryNumber}: ${reason}`,
        reference: entry.entryNumber,
        sourceType: entry.sourceType,
        sourceId: entry.sourceId,
        status: JournalEntryStatus.POSTED,
        totalDebit: normalized.totalDebit,
        totalCredit: normalized.totalCredit,
        createdById: actorId,
        postedById: actorId,
        postedAt: new Date(),
        lines: {
          create: normalized.lines.map((line, index) => ({
            lineNumber: index + 1,
            accountId: line.accountId,
            costCenterId: line.costCenterId,
            description: line.description
              ? `Reversión: ${line.description}`
              : `Reversión de ${entry.entryNumber}`,
            debit: line.debit,
            credit: line.credit,
          })),
        },
      },
      include: { lines: true },
    });

    await tx.journalEntry.update({
      where: { id: entry.id },
      data: {
        status: JournalEntryStatus.REVERSED,
        reversedEntryId: reversal.id,
      },
    });

    await this.audit.log(
      {
        userId: actorId,
        action: 'OTHER',
        entity: 'JournalEntry',
        entityId: entry.id,
        oldData: entry,
        newData: { reversal, reason },
      },
      tx,
    );

    return reversal;
  }
}
