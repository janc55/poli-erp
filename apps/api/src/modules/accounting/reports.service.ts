import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountType,
  JournalEntryStatus,
  JournalSourceType,
  NormalBalance,
  Prisma,
  ReceivablePayableStatus,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { dateOnly, decimal, money } from './accounting.utils';
import {
  BalanceSheetQueryDto,
  GeneralLedgerQueryDto,
  IncomeStatementQueryDto,
  ReportRangeDto,
  SummaryQueryDto,
  TrialBalanceQueryDto,
} from './dto/reports.dto';

const DEBIT_TYPES: AccountType[] = [
  AccountType.ASSET,
  AccountType.COST,
  AccountType.EXPENSE,
];

const typeSignedBalance = (
  type: AccountType,
  debit: Prisma.Decimal,
  credit: Prisma.Decimal,
): Prisma.Decimal =>
  DEBIT_TYPES.includes(type)
    ? money(debit.minus(credit))
    : money(credit.minus(debit));

const normalSignedBalance = (
  normalBalance: NormalBalance,
  debit: Prisma.Decimal,
  credit: Prisma.Decimal,
): Prisma.Decimal =>
  normalBalance === NormalBalance.DEBIT
    ? money(debit.minus(credit))
    : money(credit.minus(debit));

interface AccountRow {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  normalBalance: NormalBalance;
  level: number;
  parentId: string | null;
}

interface TrialBalanceNode {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  normalBalance: NormalBalance;
  level: number;
  debit: Prisma.Decimal;
  credit: Prisma.Decimal;
  balanceDebit: Prisma.Decimal;
  balanceCredit: Prisma.Decimal;
  children: TrialBalanceNode[];
}

interface StatementRow {
  accountId: string;
  code: string;
  name: string;
  type: AccountType;
  amount: Prisma.Decimal;
}

interface StatementSection {
  key: string;
  label: string;
  rows: StatementRow[];
  total: Prisma.Decimal;
}

@Injectable()
export class AccountingReportsService {
  constructor(private prisma: PrismaService) {}

  // ────────────────────────────── Libro Mayor ──────────────────────────────

  async generalLedger(clinicId: string, query: GeneralLedgerQueryDto) {
    const account = await this.findAccount(clinicId, query.accountId);
    const { start, end } = this.resolveRange(query);

    const opening = await this.sumLines(clinicId, {
      accountId: account.id,
      to: this.previousDay(start),
    });
    const openingBalance = normalSignedBalance(
      account.normalBalance,
      opening.debit,
      opening.credit,
    );

    const lines = await this.prisma.journalEntryLine.findMany({
      where: {
        accountId: account.id,
        journalEntry: {
          clinicId,
          status: JournalEntryStatus.POSTED,
          entryDate: { gte: start, lte: end },
        },
      },
      include: {
        costCenter: { select: { id: true, code: true, name: true } },
        journalEntry: {
          select: {
            id: true,
            entryNumber: true,
            category: true,
            entryDate: true,
            description: true,
            reference: true,
            sourceType: true,
            sourceId: true,
          },
        },
      },
    });

    lines.sort((a, b) => {
      const dateDiff =
        a.journalEntry.entryDate.getTime() -
        b.journalEntry.entryDate.getTime();
      if (dateDiff !== 0) return dateDiff;
      const numberDiff = a.journalEntry.entryNumber.localeCompare(
        b.journalEntry.entryNumber,
      );
      if (numberDiff !== 0) return numberDiff;
      return a.lineNumber - b.lineNumber;
    });

    let running = openingBalance;
    let totalDebit = decimal(0);
    let totalCredit = decimal(0);
    const rows = lines.map((line) => {
      const debit = money(decimal(line.debit));
      const credit = money(decimal(line.credit));
      totalDebit = totalDebit.plus(debit);
      totalCredit = totalCredit.plus(credit);
      running = normalSignedBalance(account.normalBalance, debit, credit).plus(
        running,
      );
      return {
        id: line.id,
        lineNumber: line.lineNumber,
        date: line.journalEntry.entryDate,
        entryId: line.journalEntry.id,
        entryNumber: line.journalEntry.entryNumber,
        category: line.journalEntry.category,
        description: line.description ?? line.journalEntry.description,
        reference: line.journalEntry.reference,
        costCenter: line.costCenter,
        debit,
        credit,
        balance: money(running),
      };
    });

    return {
      success: true,
      data: {
        account,
        start,
        end,
        openingBalance,
        rows,
        totalDebit: money(totalDebit),
        totalCredit: money(totalCredit),
        closingBalance: money(running),
      },
    };
  }

  // ───────────────────────── Balance de Sumas y Saldos ─────────────────────

  /** Libro Diario: asientos contabilizados del período, una fila por línea. */
  async journalBook(clinicId: string, query: ReportRangeDto) {
    const { start, end } = this.resolveRange(query);
    const entries = await this.prisma.journalEntry.findMany({
      where: {
        clinicId,
        status: JournalEntryStatus.POSTED,
        entryDate: { gte: start, lte: end },
      },
      include: {
        lines: {
          include: {
            account: { select: { code: true, name: true } },
          },
          orderBy: { lineNumber: 'asc' },
        },
      },
      orderBy: [{ entryDate: 'asc' }, { entryNumber: 'asc' }],
    });

    let totalDebit = decimal(0);
    let totalCredit = decimal(0);
    const rows = entries.flatMap((entry) =>
      entry.lines.map((line) => {
        const debit = money(decimal(line.debit));
        const credit = money(decimal(line.credit));
        totalDebit = totalDebit.plus(debit);
        totalCredit = totalCredit.plus(credit);
        return {
          entryId: entry.id,
          entryNumber: entry.entryNumber,
          entryDate: entry.entryDate,
          category: entry.category,
          description: line.description ?? entry.description,
          reference: entry.reference,
          accountCode: line.account.code,
          accountName: line.account.name,
          debit,
          credit,
        };
      }),
    );

    return {
      success: true,
      data: {
        start,
        end,
        entries: entries.length,
        rows,
        totalDebit: money(totalDebit),
        totalCredit: money(totalCredit),
      },
    };
  }

  async trialBalance(clinicId: string, query: TrialBalanceQueryDto) {
    const { start, end } = this.resolveRange(query);
    const sums = await this.lineSums(clinicId, { ...query, start, end });
    const accounts = await this.accountsByIds(
      clinicId,
      sums.map((row) => row.accountId),
    );

    const rows = sums
      .map((sum) => {
        const account = accounts.get(sum.accountId);
        if (!account) return null;
        const debit = money(decimal(sum.debit));
        const credit = money(decimal(sum.credit));
        const balance = money(debit.minus(credit));
        return {
          accountId: account.id,
          code: account.code,
          name: account.name,
          type: account.type,
          debit,
          credit,
          balanceDebit: balance.gt(0) ? balance : decimal(0),
          balanceCredit: balance.lt(0) ? balance.abs() : decimal(0),
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .sort((a, b) => a.code.localeCompare(b.code));

    const totals = rows.reduce(
      (acc, row) => ({
        debit: acc.debit.plus(row.debit),
        credit: acc.credit.plus(row.credit),
        balanceDebit: acc.balanceDebit.plus(row.balanceDebit),
        balanceCredit: acc.balanceCredit.plus(row.balanceCredit),
      }),
      {
        debit: decimal(0),
        credit: decimal(0),
        balanceDebit: decimal(0),
        balanceCredit: decimal(0),
      },
    );

    const tree = await this.buildTrialBalanceTree(clinicId, rows);

    return {
      success: true,
      data: {
        start,
        end,
        rows,
        tree,
        totals: {
          debit: money(totals.debit),
          credit: money(totals.credit),
          balanceDebit: money(totals.balanceDebit),
          balanceCredit: money(totals.balanceCredit),
        },
        balanced:
          money(totals.debit).eq(money(totals.credit)) &&
          money(totals.balanceDebit).eq(money(totals.balanceCredit)),
      },
    };
  }

  // ───────────────────────── Estado de Resultados ──────────────────────────

  async incomeStatement(clinicId: string, query: IncomeStatementQueryDto) {
    const { start, end } = this.resolveRange(query);
    const sums = await this.lineSums(clinicId, {
      ...query,
      start,
      end,
      excludeClosing: true,
    });
    const accounts = await this.accountsByIds(
      clinicId,
      sums.map((row) => row.accountId),
    );

    const revenue: StatementRow[] = [];
    const cost: StatementRow[] = [];
    const expense: StatementRow[] = [];

    for (const sum of sums) {
      const account = accounts.get(sum.accountId);
      if (!account) continue;
      if (
        account.type !== AccountType.REVENUE &&
        account.type !== AccountType.COST &&
        account.type !== AccountType.EXPENSE
      ) {
        continue;
      }
      const amount = typeSignedBalance(
        account.type,
        decimal(sum.debit),
        decimal(sum.credit),
      );
      if (amount.eq(0)) continue;
      const row: StatementRow = {
        accountId: account.id,
        code: account.code,
        name: account.name,
        type: account.type,
        amount,
      };
      if (account.type === AccountType.REVENUE) revenue.push(row);
      else if (account.type === AccountType.COST) cost.push(row);
      else expense.push(row);
    }

    const sortRows = (rows: StatementRow[]) =>
      rows.sort((a, b) => a.code.localeCompare(b.code));
    const sumRows = (rows: StatementRow[]) =>
      money(rows.reduce((total, row) => total.plus(row.amount), decimal(0)));

    const sections: StatementSection[] = [
      {
        key: 'revenue',
        label: 'Ingresos',
        rows: sortRows(revenue),
        total: sumRows(revenue),
      },
      {
        key: 'cost',
        label: 'Costos',
        rows: sortRows(cost),
        total: sumRows(cost),
      },
      {
        key: 'expense',
        label: 'Gastos',
        rows: sortRows(expense),
        total: sumRows(expense),
      },
    ];

    const revenueTotal = sections[0].total;
    const costTotal = sections[1].total;
    const expenseTotal = sections[2].total;
    const grossProfit = money(revenueTotal.minus(costTotal));
    const netIncome = money(grossProfit.minus(expenseTotal));

    return {
      success: true,
      data: {
        start,
        end,
        sections,
        totals: {
          revenue: revenueTotal,
          cost: costTotal,
          expense: expenseTotal,
          grossProfit,
          netIncome,
        },
      },
    };
  }

  // ─────────────────────────── Balance General ─────────────────────────────

  async balanceSheet(clinicId: string, query: BalanceSheetQueryDto) {
    const asOf = query.asOf ? dateOnly(query.asOf) : dateOnly(new Date());
    const sums = await this.lineSums(clinicId, { end: asOf });
    const accounts = await this.accountsByIds(
      clinicId,
      sums.map((row) => row.accountId),
    );

    const assets: StatementRow[] = [];
    const liabilities: StatementRow[] = [];
    const equity: StatementRow[] = [];
    let revenue = decimal(0);
    let cost = decimal(0);
    let expense = decimal(0);

    for (const sum of sums) {
      const account = accounts.get(sum.accountId);
      if (!account) continue;
      const amount = typeSignedBalance(
        account.type,
        decimal(sum.debit),
        decimal(sum.credit),
      );
      if (account.type === AccountType.REVENUE) revenue = revenue.plus(amount);
      else if (account.type === AccountType.COST) cost = cost.plus(amount);
      else if (account.type === AccountType.EXPENSE) expense = expense.plus(amount);
      else if (amount.eq(0)) continue;

      if (account.type === AccountType.ASSET) {
        assets.push({
          accountId: account.id,
          code: account.code,
          name: account.name,
          type: account.type,
          amount,
        });
      } else if (account.type === AccountType.LIABILITY) {
        liabilities.push({
          accountId: account.id,
          code: account.code,
          name: account.name,
          type: account.type,
          amount,
        });
      } else if (account.type === AccountType.EQUITY) {
        equity.push({
          accountId: account.id,
          code: account.code,
          name: account.name,
          type: account.type,
          amount,
        });
      }
    }

    const sortRows = (rows: StatementRow[]) =>
      rows.sort((a, b) => a.code.localeCompare(b.code));
    const sumRows = (rows: StatementRow[]) =>
      money(rows.reduce((total, row) => total.plus(row.amount), decimal(0)));

    const currentResult = money(revenue.minus(cost).minus(expense));
    const totalAssets = sumRows(assets);
    const totalLiabilities = sumRows(liabilities);
    const totalEquity = sumRows(equity);
    const totalLiabilitiesAndEquity = money(
      totalLiabilities.plus(totalEquity).plus(currentResult),
    );

    return {
      success: true,
      data: {
        asOf,
        sections: [
          { key: 'assets', label: 'Activo', rows: sortRows(assets), total: totalAssets },
          {
            key: 'liabilities',
            label: 'Pasivo',
            rows: sortRows(liabilities),
            total: totalLiabilities,
          },
          { key: 'equity', label: 'Patrimonio', rows: sortRows(equity), total: totalEquity },
        ],
        currentResult,
        totals: {
          assets: totalAssets,
          liabilities: totalLiabilities,
          equity: totalEquity,
          liabilitiesAndEquity: totalLiabilitiesAndEquity,
        },
        balanced: totalAssets.eq(totalLiabilitiesAndEquity),
      },
    };
  }

  // ────────────────────────── Resumen contable ────────────────────────────

  async summary(clinicId: string, query: SummaryQueryDto) {
    const { start, end } = this.resolveRange(query);
    const [income, balance, fiscalYear, receivables, payables] =
      await Promise.all([
        this.incomeStatement(clinicId, { start: start.toISOString(), end: end.toISOString() }),
        this.balanceSheet(clinicId, { asOf: end.toISOString() }),
        this.prisma.fiscalYear.findFirst({
          where: { clinicId, year: end.getUTCFullYear() },
          include: { periods: { orderBy: { month: 'asc' } } },
        }),
        this.prisma.accountsReceivable.aggregate({
          where: {
            clinicId,
            balance: { gt: 0 },
            status: {
              in: [
                ReceivablePayableStatus.OPEN,
                ReceivablePayableStatus.PARTIAL,
                ReceivablePayableStatus.OVERDUE,
              ],
            },
          },
          _sum: { balance: true },
          _count: true,
        }),
        this.prisma.accountsPayable.aggregate({
          where: {
            clinicId,
            balance: { gt: 0 },
            status: {
              in: [
                ReceivablePayableStatus.OPEN,
                ReceivablePayableStatus.PARTIAL,
                ReceivablePayableStatus.OVERDUE,
              ],
            },
          },
          _sum: { balance: true },
          _count: true,
        }),
      ]);

    const accountSums = await this.lineSums(clinicId, { end });
    const accounts = await this.accountsByIds(
      clinicId,
      accountSums.map((row) => row.accountId),
    );
    let cash = decimal(0);
    let bank = decimal(0);
    for (const sum of accountSums) {
      const account = accounts.get(sum.accountId);
      if (!account || account.type !== AccountType.ASSET) continue;
      const amount = typeSignedBalance(
        account.type,
        decimal(sum.debit),
        decimal(sum.credit),
      );
      if (account.code.startsWith('1.1.01')) cash = cash.plus(amount);
      else if (account.code.startsWith('1.1.02')) bank = bank.plus(amount);
    }

    const today = dateOnly(new Date());
    const [overdueReceivables, overduePayables] = await Promise.all([
      this.prisma.accountsReceivable.aggregate({
        where: {
          clinicId,
          balance: { gt: 0 },
          dueDate: { lt: today },
          status: {
            in: [
              ReceivablePayableStatus.OPEN,
              ReceivablePayableStatus.PARTIAL,
              ReceivablePayableStatus.OVERDUE,
            ],
          },
        },
        _sum: { balance: true },
      }),
      this.prisma.accountsPayable.aggregate({
        where: {
          clinicId,
          balance: { gt: 0 },
          dueDate: { lt: today },
          status: {
            in: [
              ReceivablePayableStatus.OPEN,
              ReceivablePayableStatus.PARTIAL,
              ReceivablePayableStatus.OVERDUE,
            ],
          },
        },
        _sum: { balance: true },
      }),
    ]);

    return {
      success: true,
      data: {
        start,
        end,
        revenue: income.data.totals.revenue,
        cost: income.data.totals.cost,
        expense: income.data.totals.expense,
        netIncome: income.data.totals.netIncome,
        cash: money(cash),
        bank: money(bank),
        receivables: {
          count: receivables._count,
          balance: money(decimal(receivables._sum.balance)),
          overdue: money(decimal(overdueReceivables._sum.balance)),
        },
        payables: {
          count: payables._count,
          balance: money(decimal(payables._sum.balance)),
          overdue: money(decimal(overduePayables._sum.balance)),
        },
        fiscalYear: fiscalYear
          ? {
              id: fiscalYear.id,
              year: fiscalYear.year,
              name: fiscalYear.name,
              periods: fiscalYear.periods,
            }
          : null,
        balanceSheetBalanced: balance.data.balanced,
      },
    };
  }

  // ────────────────────────────── Utilidades ───────────────────────────────

  async findAccount(clinicId: string, accountId: string) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, clinicId },
      select: {
        id: true,
        code: true,
        name: true,
        type: true,
        normalBalance: true,
        level: true,
        parentId: true,
        allowMovements: true,
        isActive: true,
      },
    });
    if (!account) throw new NotFoundException('Cuenta contable no encontrada');
    if (!account.allowMovements) {
      throw new BadRequestException(
        'El Libro Mayor requiere una cuenta que permita movimientos',
      );
    }
    return account;
  }

  private resolveRange(query: ReportRangeDto) {
    const now = new Date();
    const start = query.start
      ? dateOnly(query.start)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const end = query.end
      ? dateOnly(query.end)
      : dateOnly(now);
    if (start > end) {
      throw new BadRequestException(
        'La fecha de inicio no puede ser mayor a la fecha fin',
      );
    }
    return { start, end };
  }

  private previousDay(date: Date) {
    const previous = new Date(date);
    previous.setUTCDate(previous.getUTCDate() - 1);
    return previous;
  }

  private async sumLines(
    clinicId: string,
    filters: { accountId?: string; from?: Date; to?: Date },
  ) {
    const result = await this.prisma.journalEntryLine.aggregate({
      where: {
        ...(filters.accountId && { accountId: filters.accountId }),
        journalEntry: {
          clinicId,
          status: JournalEntryStatus.POSTED,
          ...((filters.from || filters.to) && {
            entryDate: {
              ...(filters.from && { gte: filters.from }),
              ...(filters.to && { lte: filters.to }),
            },
          }),
        },
      },
      _sum: { debit: true, credit: true },
    });
    return {
      debit: money(decimal(result._sum.debit)),
      credit: money(decimal(result._sum.credit)),
    };
  }

  private async lineSums(
    clinicId: string,
    filters: {
      start?: Date;
      end?: Date;
      costCenterId?: string;
      excludeClosing?: boolean;
    },
  ) {
    const grouped = await this.prisma.journalEntryLine.groupBy({
      by: ['accountId'],
      where: {
        ...(filters.costCenterId && {
          costCenterId: filters.costCenterId,
        }),
        journalEntry: {
          clinicId,
          status: JournalEntryStatus.POSTED,
          ...(filters.excludeClosing && {
            sourceType: { not: JournalSourceType.PERIOD_CLOSING },
          }),
          ...((filters.start || filters.end) && {
            entryDate: {
              ...(filters.start && { gte: filters.start }),
              ...(filters.end && { lte: filters.end }),
            },
          }),
        },
      },
      _sum: { debit: true, credit: true },
    });
    return grouped.map((row) => ({
      accountId: row.accountId,
      debit: money(decimal(row._sum.debit)),
      credit: money(decimal(row._sum.credit)),
    }));
  }

  private async accountsByIds(clinicId: string, ids: string[]) {
    if (ids.length === 0) return new Map<string, AccountRow>();
    const accounts = await this.prisma.account.findMany({
      where: { clinicId, id: { in: ids } },
      select: {
        id: true,
        code: true,
        name: true,
        type: true,
        normalBalance: true,
        level: true,
        parentId: true,
      },
    });
    return new Map(accounts.map((account) => [account.id, account]));
  }

  private async buildTrialBalanceTree(
    clinicId: string,
    rows: Array<{
      accountId: string;
      debit: Prisma.Decimal;
      credit: Prisma.Decimal;
    }>,
  ): Promise<TrialBalanceNode[]> {
    const accounts = await this.prisma.account.findMany({
      where: { clinicId },
      orderBy: { code: 'asc' },
    });
    const nodes = new Map<string, TrialBalanceNode>();
    for (const account of accounts) {
      nodes.set(account.id, {
        id: account.id,
        code: account.code,
        name: account.name,
        type: account.type,
        normalBalance: account.normalBalance,
        level: account.level,
        debit: decimal(0),
        credit: decimal(0),
        balanceDebit: decimal(0),
        balanceCredit: decimal(0),
        children: [],
      });
    }

    for (const row of rows) {
      let node = nodes.get(row.accountId);
      let databaseNode = accounts.find(
        (account) => account.id === row.accountId,
      );
      while (node && databaseNode) {
        node.debit = node.debit.plus(row.debit);
        node.credit = node.credit.plus(row.credit);
        if (!databaseNode.parentId) break;
        node = nodes.get(databaseNode.parentId);
        databaseNode = accounts.find(
          (account) => account.id === databaseNode?.parentId,
        );
      }
    }

    for (const node of nodes.values()) {
      const balance = node.debit.minus(node.credit);
      node.balanceDebit = balance.gt(0) ? money(balance) : decimal(0);
      node.balanceCredit = balance.lt(0)
        ? money(balance.abs())
        : decimal(0);
      node.debit = money(node.debit);
      node.credit = money(node.credit);
    }

    const roots: TrialBalanceNode[] = [];
    for (const node of nodes.values()) {
      const account = accounts.find((item) => item.id === node.id);
      if (account?.parentId && nodes.has(account.parentId)) {
        nodes.get(account.parentId)!.children.push(node);
      } else if (node.debit.gt(0) || node.credit.gt(0)) {
        roots.push(node);
      }
    }

    return roots.sort((a, b) => a.code.localeCompare(b.code));
  }
}
