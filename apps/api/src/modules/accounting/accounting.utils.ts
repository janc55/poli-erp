import { BadRequestException } from '@nestjs/common';
import {
  DocumentSequenceType,
  Prisma,
  VoucherCategory,
} from '@poli-erp/database';
import type { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';

export const decimal = (
  value: number | string | Prisma.Decimal | null | undefined,
): Prisma.Decimal =>
  value instanceof Prisma.Decimal
    ? value
    : new Prisma.Decimal(value ?? 0);

export const money = (value: Prisma.Decimal): Prisma.Decimal =>
  value.toDecimalPlaces(2);

export function dateOnly(value: Date | string): Date {
  const date = typeof value === 'string' ? new Date(value) : value;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export interface JournalLineInput {
  accountId: string;
  costCenterId?: string;
  description?: string;
  debit?: number | string | Prisma.Decimal;
  credit?: number | string | Prisma.Decimal;
}

export interface NormalizedLine {
  accountId: string;
  costCenterId: string | null;
  description: string | null;
  debit: Prisma.Decimal;
  credit: Prisma.Decimal;
}

export interface NormalizedJournal {
  lines: NormalizedLine[];
  totalDebit: Prisma.Decimal;
  totalCredit: Prisma.Decimal;
}

export async function normalizeJournalLines(
  tx: Prisma.TransactionClient,
  clinicId: string,
  lines: JournalLineInput[],
): Promise<NormalizedJournal> {
  if (!lines || lines.length < 2) {
    throw new BadRequestException('El asiento requiere al menos dos líneas');
  }

  const accountIds = [...new Set(lines.map((line) => line.accountId))];
  const accounts = await tx.account.findMany({
    where: { id: { in: accountIds }, clinicId },
    select: { id: true, allowMovements: true, isActive: true, code: true },
  });
  const accountMap = new Map(accounts.map((account) => [account.id, account]));

  const costCenterIds = [
    ...new Set(
      lines
        .map((line) => line.costCenterId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  if (costCenterIds.length > 0) {
    const centers = await tx.costCenter.findMany({
      where: { id: { in: costCenterIds }, clinicId },
      select: { id: true },
    });
    if (centers.length !== costCenterIds.length) {
      throw new BadRequestException('Centro de costo no encontrado');
    }
  }

  let totalDebit = decimal(0);
  let totalCredit = decimal(0);

  const normalized = lines.map((line) => {
    const account = accountMap.get(line.accountId);
    if (!account) {
      throw new BadRequestException('Cuenta contable no encontrada');
    }
    if (!account.isActive) {
      throw new BadRequestException(`La cuenta ${account.code} está inactiva`);
    }
    if (!account.allowMovements) {
      throw new BadRequestException(
        `La cuenta ${account.code} no permite movimientos directos`,
      );
    }

    const debit = money(decimal(line.debit));
    const credit = money(decimal(line.credit));
    if (debit.isNegative() || credit.isNegative()) {
      throw new BadRequestException('Los importes no pueden ser negativos');
    }
    const debitPositive = debit.gt(0);
    const creditPositive = credit.gt(0);
    if (debitPositive === creditPositive) {
      throw new BadRequestException(
        'Cada línea debe tener Debe o Haber, nunca ambos ni ninguno',
      );
    }

    totalDebit = totalDebit.plus(debit);
    totalCredit = totalCredit.plus(credit);

    return {
      accountId: line.accountId,
      costCenterId: line.costCenterId ?? null,
      description: line.description?.trim() || null,
      debit,
      credit,
    };
  });

  totalDebit = money(totalDebit);
  totalCredit = money(totalCredit);

  if (totalDebit.lte(0)) {
    throw new BadRequestException('El asiento debe tener un importe mayor a cero');
  }
  if (!totalDebit.eq(totalCredit)) {
    throw new BadRequestException(
      `El asiento está descuadrado: Debe ${totalDebit} vs Haber ${totalCredit}`,
    );
  }

  return { lines: normalized, totalDebit, totalCredit };
}

export async function findOpenPeriod(
  tx: Prisma.TransactionClient,
  clinicId: string,
  entryDate: Date,
) {
  const date = dateOnly(entryDate);
  const period = await tx.fiscalPeriod.findFirst({
    where: {
      clinicId,
      startDate: { lte: date },
      endDate: { gte: date },
    },
  });
  if (!period) {
    throw new BadRequestException(
      'No existe un período fiscal para la fecha del asiento',
    );
  }
  if (period.status !== 'OPEN') {
    throw new BadRequestException(
      `El período ${period.name} está ${
        period.status === 'CLOSED' ? 'cerrado' : 'bloqueado'
      }`,
    );
  }
  return period;
}

export function categorySequence(category: VoucherCategory): {
  type: DocumentSequenceType;
  prefix: string;
} {
  switch (category) {
    case VoucherCategory.INCOME:
      return { type: DocumentSequenceType.JOURNAL_INCOME, prefix: 'CI' };
    case VoucherCategory.EXPENSE:
      return { type: DocumentSequenceType.JOURNAL_EXPENSE, prefix: 'CE' };
    default:
      return { type: DocumentSequenceType.JOURNAL_TRANSFER, prefix: 'CT' };
  }
}

export async function nextEntryNumber(
  tx: Prisma.TransactionClient,
  sequences: DocumentSequenceService,
  clinicId: string,
  category: VoucherCategory,
) {
  const sequence = categorySequence(category);
  return sequences.nextNumber(tx, clinicId, sequence.type, sequence.prefix);
}
