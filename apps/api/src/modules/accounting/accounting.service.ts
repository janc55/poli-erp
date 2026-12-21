import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountingEventCode,
  AccountType,
  JournalEntryStatus,
  JournalSourceType,
  NormalBalance,
  Prisma,
  VoucherCategory,
  seedAccounting,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { AccountingPostingService } from './posting.service';
import { decimal, money } from './accounting.utils';
import {
  AccountQueryDto,
  CreateAccountDto,
  CreateCostCenterDto,
  CreateFiscalYearDto,
  PeriodActionDto,
  UpdateAccountDto,
  UpdateMappingDto,
  UpdateMappingsDto,
} from './dto/accounting.dto';

interface AccountNode {
  id: string;
  code: string;
  name: string;
  level: number;
  type: AccountType;
  normalBalance: NormalBalance;
  allowMovements: boolean;
  isSystem: boolean;
  isActive: boolean;
  parentId: string | null;
  children: AccountNode[];
}

interface ClosingComputation {
  revenue: Prisma.Decimal;
  cost: Prisma.Decimal;
  expense: Prisma.Decimal;
  netIncome: Prisma.Decimal;
  lines: Array<{
    accountId: string;
    debit?: Prisma.Decimal;
    credit?: Prisma.Decimal;
    description?: string;
  }>;
  accounts: Array<{
    id: string;
    code: string;
    name: string;
    type: AccountType;
    balance: Prisma.Decimal;
  }>;
  missingAccounts: string[];
}

const defaultBalance = (type: AccountType): NormalBalance =>
  type === AccountType.ASSET ||
  type === AccountType.COST ||
  type === AccountType.EXPENSE
    ? NormalBalance.DEBIT
    : NormalBalance.CREDIT;

@Injectable()
export class AccountingService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private posting: AccountingPostingService,
  ) {}

  // ───────────────────────── Plan de cuentas ─────────────────────────

  async getAccounts(clinicId: string, query: AccountQueryDto) {
    const where: Prisma.AccountWhereInput = {
      clinicId,
      ...(query.type && { type: query.type }),
      ...(query.allowMovements !== undefined && {
        allowMovements: query.allowMovements,
      }),
      ...(query.isActive !== undefined && { isActive: query.isActive }),
      ...(query.search && {
        OR: [
          { code: { contains: query.search, mode: 'insensitive' } },
          { name: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
    };

    const accounts = await this.prisma.account.findMany({
      where,
      orderBy: { code: 'asc' },
    });

    if (query.flat) return { success: true, data: accounts };

    const nodes = new Map<string, AccountNode>();
    for (const account of accounts) {
      nodes.set(account.id, { ...account, children: [] });
    }
    const roots: AccountNode[] = [];
    for (const node of nodes.values()) {
      if (node.parentId && nodes.has(node.parentId)) {
        nodes.get(node.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }

    return { success: true, data: roots };
  }

  async createAccount(
    clinicId: string,
    userId: string,
    dto: CreateAccountDto,
  ) {
    const existing = await this.prisma.account.findFirst({
      where: { clinicId, code: dto.code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`El código ${dto.code} ya existe`);
    }

    let parent = null;
    if (dto.parentId) {
      parent = await this.prisma.account.findFirst({
        where: { id: dto.parentId, clinicId },
      });
      if (!parent) throw new NotFoundException('Cuenta padre no encontrada');
      if (parent.type !== dto.type) {
        throw new BadRequestException(
          'El tipo de la subcuenta debe coincidir con la cuenta padre',
        );
      }
      if (!dto.code.startsWith(`${parent.code}.`)) {
        throw new BadRequestException(
          `El código debe comenzar con ${parent.code}.`,
        );
      }
    }

    const level = parent ? parent.level + 1 : dto.code.split('.').length;
    if (level > 5) {
      throw new BadRequestException('La jerarquía admite hasta 5 niveles');
    }
    if (parent && dto.code.split('.').length !== level) {
      throw new BadRequestException(
        'El código no coincide con el nivel de la cuenta padre',
      );
    }

    const account = await this.prisma.account.create({
      data: {
        clinicId,
        parentId: parent?.id ?? null,
        code: dto.code,
        name: dto.name,
        level,
        type: dto.type,
        normalBalance: dto.normalBalance ?? defaultBalance(dto.type),
        allowMovements: dto.allowMovements ?? false,
        isSystem: false,
      },
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'Account',
      entityId: account.id,
      newData: account,
    });

    return { success: true, data: account };
  }

  async updateAccount(
    clinicId: string,
    userId: string,
    id: string,
    dto: UpdateAccountDto,
  ) {
    const account = await this.prisma.account.findFirst({
      where: { id, clinicId },
      include: { _count: { select: { children: true } } },
    });
    if (!account) throw new NotFoundException('Cuenta no encontrada');

    if (account.isSystem && dto.isActive === false) {
      throw new BadRequestException(
        'No se puede desactivar una cuenta del sistema',
      );
    }
    if (dto.isActive === false && account._count.children > 0) {
      throw new BadRequestException(
        'No se puede desactivar una cuenta con subcuentas',
      );
    }
    if (dto.allowMovements === true && account._count.children > 0) {
      throw new BadRequestException(
        'Una cuenta con subcuentas no puede recibir movimientos directos',
      );
    }

    const updated = await this.prisma.account.update({
      where: { id },
      data: dto,
    });

    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'Account',
      entityId: id,
      oldData: account,
      newData: updated,
    });

    return { success: true, data: updated };
  }

  async seedDefaultAccounts(clinicId: string, userId: string) {
    const result = await seedAccounting(this.prisma, clinicId);
    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'AccountingSeed',
      entityId: clinicId,
      newData: result,
    });
    return { success: true, data: result };
  }

  // ───────────────────────── Centros de costo ─────────────────────────

  async getCostCenters(clinicId: string) {
    const data = await this.prisma.costCenter.findMany({
      where: { clinicId },
      orderBy: { code: 'asc' },
    });
    return { success: true, data };
  }

  async createCostCenter(
    clinicId: string,
    userId: string,
    dto: CreateCostCenterDto,
  ) {
    const existing = await this.prisma.costCenter.findFirst({
      where: { clinicId, code: dto.code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`El centro ${dto.code} ya existe`);
    }

    const center = await this.prisma.costCenter.create({
      data: { clinicId, code: dto.code, name: dto.name },
    });
    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'CostCenter',
      entityId: center.id,
      newData: center,
    });
    return { success: true, data: center };
  }

  // ───────────────────────── Mapeos contables ─────────────────────────

  async getMappings(clinicId: string) {
    const data = await this.prisma.accountingMapping.findMany({
      where: { clinicId },
      include: {
        debitAccount: { select: { id: true, code: true, name: true } },
        creditAccount: { select: { id: true, code: true, name: true } },
      },
      orderBy: { eventCode: 'asc' },
    });
    return { success: true, data };
  }

  async updateMapping(
    clinicId: string,
    userId: string,
    eventCode: AccountingEventCode,
    dto: UpdateMappingDto,
  ) {    const [debit, credit] = await Promise.all([
      this.prisma.account.findFirst({
        where: { id: dto.debitAccountId, clinicId },
      }),
      this.prisma.account.findFirst({
        where: { id: dto.creditAccountId, clinicId },
      }),
    ]);
    if (!debit || !credit) {
      throw new NotFoundException('Cuenta contable no encontrada');
    }
    if (!debit.allowMovements || !credit.allowMovements) {
      throw new BadRequestException(
        'Las cuentas del mapeo deben permitir movimientos',
      );
    }

    const existing = await this.prisma.accountingMapping.findUnique({
      where: { clinicId_eventCode: { clinicId, eventCode } },
    });

    const mapping = await this.prisma.accountingMapping.upsert({
      where: { clinicId_eventCode: { clinicId, eventCode } },
      update: {
        debitAccountId: debit.id,
        creditAccountId: credit.id,
        description: dto.description ?? existing?.description ?? eventCode,
        isActive: dto.isActive ?? true,
      },
      create: {
        clinicId,
        eventCode,
        debitAccountId: debit.id,
        creditAccountId: credit.id,
        description: dto.description ?? eventCode,
        isActive: dto.isActive ?? true,
      },
      include: {
        debitAccount: { select: { id: true, code: true, name: true } },
        creditAccount: { select: { id: true, code: true, name: true } },
      },
    });

    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'AccountingMapping',
      entityId: mapping.id,
      oldData: existing,
      newData: mapping,
    });

    return { success: true, data: mapping };
  }

  async updateMappings(
    clinicId: string,
    userId: string,
    dto: UpdateMappingsDto,
  ) {
    const results = [];
    for (const item of dto.mappings) {
      const result = await this.updateMapping(clinicId, userId, item.eventCode, {
        debitAccountId: item.debitAccountId,
        creditAccountId: item.creditAccountId,
        description: item.description,
      });
      results.push(result.data);
    }
    return { success: true, data: results };
  }

  // ───────────────────────── Períodos fiscales ─────────────────────────

  async getFiscalYears(clinicId: string) {
    const data = await this.prisma.fiscalYear.findMany({
      where: { clinicId },
      include: { periods: { orderBy: { month: 'asc' } } },
      orderBy: { year: 'desc' },
    });
    return { success: true, data };
  }

  async createFiscalYear(
    clinicId: string,
    userId: string,
    dto: CreateFiscalYearDto,
  ) {
    const existing = await this.prisma.fiscalYear.findFirst({
      where: { clinicId, year: dto.year },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`La gestión ${dto.year} ya existe`);
    }

    const startDate = new Date(Date.UTC(dto.year, 0, 1));
    const endDate = new Date(Date.UTC(dto.year, 11, 31));

    const fiscalYear = await this.prisma.$transaction(async (tx) => {
      const year = await tx.fiscalYear.create({
        data: {
          clinicId,
          year: dto.year,
          name: dto.name ?? `Gestión ${dto.year}`,
          startDate,
          endDate,
        },
      });

      await tx.fiscalPeriod.createMany({
        data: Array.from({ length: 12 }, (_, index) => {
          const month = index + 1;
          return {
            clinicId,
            fiscalYearId: year.id,
            month,
            name: `${dto.year}-${String(month).padStart(2, '0')}`,
            startDate: new Date(Date.UTC(dto.year, index, 1)),
            endDate: new Date(Date.UTC(dto.year, index + 1, 0)),
            status: 'OPEN' as const,
          };
        }),
      });

      return tx.fiscalYear.findUniqueOrThrow({
        where: { id: year.id },
        include: { periods: { orderBy: { month: 'asc' } } },
      });
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'FiscalYear',
      entityId: fiscalYear.id,
      newData: fiscalYear,
    });

    return { success: true, data: fiscalYear };
  }

  async closePeriod(
    clinicId: string,
    userId: string,
    periodId: string,
    dto: PeriodActionDto,
  ) {
    const period = await this.prisma.fiscalPeriod.findFirst({
      where: { id: periodId, clinicId },
    });
    if (!period) throw new NotFoundException('Período no encontrado');
    if (period.status === 'CLOSED') {
      throw new BadRequestException('El período ya está cerrado');
    }
    if (period.status === 'LOCKED') {
      throw new BadRequestException('El período está bloqueado');
    }

    const updated = await this.prisma.fiscalPeriod.update({
      where: { id: periodId },
      data: {
        status: 'CLOSED',
        closedById: userId,
        closedAt: new Date(),
      },
    });

    await this.audit.log({
      userId,
      action: 'CLOSE',
      entity: 'FiscalPeriod',
      entityId: periodId,
      oldData: period,
      newData: { ...updated, reason: dto.reason },
    });

    return { success: true, data: updated };
  }

  async reopenPeriod(
    clinicId: string,
    userId: string,
    periodId: string,
    dto: PeriodActionDto,
  ) {
    const period = await this.prisma.fiscalPeriod.findFirst({
      where: { id: periodId, clinicId },
    });
    if (!period) throw new NotFoundException('Período no encontrado');
    if (period.status === 'OPEN') {
      throw new BadRequestException('El período ya está abierto');
    }
    if (period.status === 'LOCKED') {
      throw new BadRequestException('El período está bloqueado');
    }

    const updated = await this.prisma.fiscalPeriod.update({
      where: { id: periodId },
      data: { status: 'OPEN', closedById: null, closedAt: null },
    });

    await this.audit.log({
      userId,
      action: 'OTHER',
      entity: 'FiscalPeriod',
      entityId: periodId,
      oldData: period,
      newData: { ...updated, reason: dto.reason },
    });

    return { success: true, data: updated };
  }

  // Cierre y reapertura de gestión

  async getClosingPreview(clinicId: string, fiscalYearId: string) {
    const fiscalYear = await this.prisma.fiscalYear.findFirst({
      where: { id: fiscalYearId, clinicId },
      include: { periods: { orderBy: { month: 'asc' } } },
    });
    if (!fiscalYear) {
      throw new NotFoundException('Gestión fiscal no encontrada');
    }

    const client = this.prisma as unknown as Prisma.TransactionClient;
    const [computation, closingEntry, draftEntries] = await Promise.all([
      this.computeClosing(client, clinicId, fiscalYear),
      this.findActiveClosingEntry(client, clinicId, fiscalYear.id),
      this.prisma.journalEntry.count({
        where: {
          clinicId,
          status: JournalEntryStatus.DRAFT,
          entryDate: {
            gte: fiscalYear.startDate,
            lte: fiscalYear.endDate,
          },
        },
      }),
    ]);

    const closingPeriod = fiscalYear.periods.find(
      (period) =>
        period.startDate.getTime() <= fiscalYear.endDate.getTime() &&
        period.endDate.getTime() >= fiscalYear.endDate.getTime(),
    );
    const blockers: string[] = [];
    if (fiscalYear.isClosed) {
      blockers.push('La gestión ya está cerrada.');
    }
    if (closingEntry) {
      blockers.push(
        `Ya existe un asiento de cierre activo (${closingEntry.entryNumber}).`,
      );
    }
    if (draftEntries > 0) {
      blockers.push(
        `Existen ${draftEntries} asiento(s) en borrador dentro de la gestión. Contabilízalos o elimínalos antes de cerrar.`,
      );
    }
    if (!closingPeriod) {
      blockers.push('No existe un período fiscal que cubra la fecha de cierre.');
    } else if (closingPeriod.status !== 'OPEN') {
      blockers.push(
        `El período ${closingPeriod.name} debe estar abierto para registrar el asiento de cierre (estado actual: ${closingPeriod.status}).`,
      );
    }
    if (computation.missingAccounts.length > 0) {
      blockers.push(
        `Faltan cuentas de cierre: ${computation.missingAccounts.join(', ')}.`,
      );
    }

    return {
      success: true,
      data: {
        fiscalYear: {
          id: fiscalYear.id,
          year: fiscalYear.year,
          name: fiscalYear.name,
          startDate: fiscalYear.startDate,
          endDate: fiscalYear.endDate,
          isClosed: fiscalYear.isClosed,
        },
        periods: {
          total: fiscalYear.periods.length,
          open: fiscalYear.periods.filter((period) => period.status === 'OPEN')
            .length,
          closed: fiscalYear.periods.filter(
            (period) => period.status === 'CLOSED',
          ).length,
          locked: fiscalYear.periods.filter(
            (period) => period.status === 'LOCKED',
          ).length,
        },
        result: {
          revenue: computation.revenue,
          cost: computation.cost,
          expense: computation.expense,
          netIncome: computation.netIncome,
        },
        accounts: computation.accounts,
        draftEntries,
        closingEntry: closingEntry
          ? {
              id: closingEntry.id,
              entryNumber: closingEntry.entryNumber,
              entryDate: closingEntry.entryDate,
              description: closingEntry.description,
              status: closingEntry.status,
              totalDebit: closingEntry.totalDebit,
              totalCredit: closingEntry.totalCredit,
            }
          : null,
        canClose: blockers.length === 0,
        blockers,
      },
    };
  }

  async closeFiscalYear(
    clinicId: string,
    userId: string,
    fiscalYearId: string,
    dto: PeriodActionDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const fiscalYear = await tx.fiscalYear.findFirst({
        where: { id: fiscalYearId, clinicId },
        include: { periods: true },
      });
      if (!fiscalYear) {
        throw new NotFoundException('Gestión fiscal no encontrada');
      }
      if (fiscalYear.isClosed) {
        throw new BadRequestException('La gestión ya está cerrada');
      }

      const existingClosing = await this.findActiveClosingEntry(
        tx,
        clinicId,
        fiscalYear.id,
      );
      if (existingClosing) {
        throw new BadRequestException(
          `Ya existe un asiento de cierre activo (${existingClosing.entryNumber})`,
        );
      }

      const draftEntries = await tx.journalEntry.count({
        where: {
          clinicId,
          status: JournalEntryStatus.DRAFT,
          entryDate: {
            gte: fiscalYear.startDate,
            lte: fiscalYear.endDate,
          },
        },
      });
      if (draftEntries > 0) {
        throw new BadRequestException(
          `Existen ${draftEntries} asiento(s) en borrador dentro de la gestión. Contabilízalos o elimínalos antes de cerrar.`,
        );
      }

      const closingPeriod = fiscalYear.periods.find(
        (period) =>
          period.startDate.getTime() <= fiscalYear.endDate.getTime() &&
          period.endDate.getTime() >= fiscalYear.endDate.getTime(),
      );
      if (!closingPeriod) {
        throw new BadRequestException(
          'No existe un período fiscal que cubra la fecha de cierre.',
        );
      }
      if (closingPeriod.status !== 'OPEN') {
        throw new BadRequestException(
          `El período ${closingPeriod.name} debe estar abierto para registrar el asiento de cierre (estado actual: ${closingPeriod.status}).`,
        );
      }

      const computation = await this.computeClosing(tx, clinicId, fiscalYear);
      if (computation.missingAccounts.length > 0) {
        throw new BadRequestException(
          `Faltan cuentas de cierre: ${computation.missingAccounts.join(', ')}. Ejecuta la semilla del plan de cuentas.`,
        );
      }

      let closingEntry = null;
      if (computation.lines.length >= 2) {
        const existingCount = await tx.journalEntry.count({
          where: {
            clinicId,
            sourceType: JournalSourceType.PERIOD_CLOSING,
            sourceId: { startsWith: `${fiscalYear.id}:` },
          },
        });
        const reason = dto.reason?.trim();
        closingEntry = await this.posting.postAutomaticEntry(
          tx,
          clinicId,
          userId,
          null,
          {
            entryDate: fiscalYear.endDate,
            description: `Cierre de gestión ${fiscalYear.year}${
              reason ? `: ${reason}` : ''
            }`,
            reference: `Cierre ${fiscalYear.year}`,
            sourceType: JournalSourceType.PERIOD_CLOSING,
            sourceId: `${fiscalYear.id}:${existingCount + 1}`,
            category: VoucherCategory.TRANSFER,
            lines: computation.lines,
          },
        );
      }

      const now = new Date();
      const openPeriods = fiscalYear.periods.filter(
        (period) => period.status === 'OPEN',
      );
      if (openPeriods.length > 0) {
        await tx.fiscalPeriod.updateMany({
          where: { id: { in: openPeriods.map((period) => period.id) } },
          data: {
            status: 'CLOSED',
            closedById: userId,
            closedAt: now,
          },
        });
      }

      const updated = await tx.fiscalYear.update({
        where: { id: fiscalYear.id },
        data: { isClosed: true },
        include: { periods: { orderBy: { month: 'asc' } } },
      });

      const result = {
        revenue: computation.revenue,
        cost: computation.cost,
        expense: computation.expense,
        netIncome: computation.netIncome,
      };

      await this.audit.log(
        {
          userId,
          action: 'CLOSE',
          entity: 'FiscalYear',
          entityId: fiscalYear.id,
          oldData: fiscalYear,
          newData: {
            ...updated,
            closingEntryId: closingEntry?.id ?? null,
            result,
            reason: dto.reason,
          },
        },
        tx,
      );

      return {
        success: true,
        data: {
          fiscalYear: updated,
          closingEntry,
          result,
        },
      };
    });
  }

  async reopenFiscalYear(
    clinicId: string,
    userId: string,
    fiscalYearId: string,
    dto: PeriodActionDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const fiscalYear = await tx.fiscalYear.findFirst({
        where: { id: fiscalYearId, clinicId },
        include: { periods: true },
      });
      if (!fiscalYear) {
        throw new NotFoundException('Gestión fiscal no encontrada');
      }
      if (!fiscalYear.isClosed) {
        throw new BadRequestException('La gestión no está cerrada');
      }
      if (fiscalYear.periods.some((period) => period.status === 'LOCKED')) {
        throw new BadRequestException(
          'La gestión tiene períodos bloqueados y no puede reabrirse.',
        );
      }

      const closingEntry = await this.findActiveClosingEntry(
        tx,
        clinicId,
        fiscalYear.id,
      );

      await tx.fiscalYear.update({
        where: { id: fiscalYear.id },
        data: { isClosed: false },
      });
      await tx.fiscalPeriod.updateMany({
        where: { fiscalYearId: fiscalYear.id, clinicId },
        data: { status: 'OPEN', closedById: null, closedAt: null },
      });

      let reversal = null;
      if (closingEntry) {
        const reason = dto.reason?.trim();
        reversal = await this.posting.postAutomaticEntry(
          tx,
          clinicId,
          userId,
          null,
          {
            entryDate: fiscalYear.endDate,
            description: `Reversión del cierre de gestión ${fiscalYear.year}${
              reason ? `: ${reason}` : ''
            }`,
            reference: closingEntry.entryNumber,
            sourceType: JournalSourceType.PERIOD_CLOSING,
            sourceId: `${fiscalYear.id}:reversal:${closingEntry.id}`,
            category: VoucherCategory.TRANSFER,
            lines: closingEntry.lines.map((line) => ({
              accountId: line.accountId,
              costCenterId: line.costCenterId ?? undefined,
              description: line.description
                ? `Reversión: ${line.description}`
                : undefined,
              debit: line.credit,
              credit: line.debit,
            })),
          },
        );
        if (!reversal) {
          throw new BadRequestException(
            'No se pudo generar el contra-asiento de reapertura',
          );
        }
        await tx.journalEntry.update({
          where: { id: closingEntry.id },
          data: {
            status: JournalEntryStatus.REVERSED,
            reversedEntryId: reversal.id,
          },
        });
      }

      const updated = await tx.fiscalYear.findUniqueOrThrow({
        where: { id: fiscalYear.id },
        include: { periods: { orderBy: { month: 'asc' } } },
      });

      await this.audit.log(
        {
          userId,
          action: 'OPEN',
          entity: 'FiscalYear',
          entityId: fiscalYear.id,
          oldData: fiscalYear,
          newData: {
            ...updated,
            reversalEntryId: reversal?.id ?? null,
            reason: dto.reason,
          },
        },
        tx,
      );

      return {
        success: true,
        data: {
          fiscalYear: updated,
          reversalEntry: reversal,
        },
      };
    });
  }

  private async findActiveClosingEntry(
    client: Prisma.TransactionClient,
    clinicId: string,
    fiscalYearId: string,
  ) {
    return client.journalEntry.findFirst({
      where: {
        clinicId,
        sourceType: JournalSourceType.PERIOD_CLOSING,
        status: JournalEntryStatus.POSTED,
        sourceId: { startsWith: `${fiscalYearId}:` },
        NOT: { sourceId: { contains: ':reversal:' } },
      },
      include: {
        lines: {
          include: {
            account: { select: { id: true, code: true, name: true } },
          },
          orderBy: { lineNumber: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async computeClosing(
    client: Prisma.TransactionClient,
    clinicId: string,
    fiscalYear: {
      id: string;
      year: number;
      startDate: Date;
      endDate: Date;
    },
  ): Promise<ClosingComputation> {
    const grouped = await client.journalEntryLine.groupBy({
      by: ['accountId'],
      where: {
        journalEntry: {
          clinicId,
          status: JournalEntryStatus.POSTED,
          sourceType: { not: JournalSourceType.PERIOD_CLOSING },
          entryDate: {
            gte: fiscalYear.startDate,
            lte: fiscalYear.endDate,
          },
        },
      },
      _sum: { debit: true, credit: true },
    });

    const accountIds = grouped.map((row) => row.accountId);
    const accounts = await client.account.findMany({
      where: {
        clinicId,
        OR: [
          ...(accountIds.length > 0 ? [{ id: { in: accountIds } }] : []),
          { code: { in: ['3.1.03.001', '3.1.02.001'] } },
        ],
      },
      select: {
        id: true,
        code: true,
        name: true,
        type: true,
        allowMovements: true,
      },
    });
    const accountsById = new Map(
      accounts.map((account) => [account.id, account]),
    );

    let revenue = decimal(0);
    let cost = decimal(0);
    let expense = decimal(0);
    const lines: ClosingComputation['lines'] = [];
    const accountsWithBalance: ClosingComputation['accounts'] = [];

    for (const row of grouped) {
      const account = accountsById.get(row.accountId);
      if (!account) continue;
      const debit = decimal(row._sum.debit);
      const credit = decimal(row._sum.credit);
      const label = `Cierre de ${account.code} ${account.name}`;

      if (account.type === AccountType.REVENUE) {
        const balance = money(credit.minus(debit));
        revenue = revenue.plus(balance);
        if (balance.gt(0)) {
          lines.push({ accountId: account.id, debit: balance, description: label });
        } else if (balance.lt(0)) {
          lines.push({
            accountId: account.id,
            credit: balance.abs(),
            description: label,
          });
        }
        if (!balance.eq(0)) {
          accountsWithBalance.push({
            id: account.id,
            code: account.code,
            name: account.name,
            type: account.type,
            balance,
          });
        }
      } else if (
        account.type === AccountType.COST ||
        account.type === AccountType.EXPENSE
      ) {
        const balance = money(debit.minus(credit));
        if (account.type === AccountType.COST) {
          cost = cost.plus(balance);
        } else {
          expense = expense.plus(balance);
        }
        if (balance.gt(0)) {
          lines.push({
            accountId: account.id,
            credit: balance,
            description: label,
          });
        } else if (balance.lt(0)) {
          lines.push({
            accountId: account.id,
            debit: balance.abs(),
            description: label,
          });
        }
        if (!balance.eq(0)) {
          accountsWithBalance.push({
            id: account.id,
            code: account.code,
            name: account.name,
            type: account.type,
            balance,
          });
        }
      }
    }

    revenue = money(revenue);
    cost = money(cost);
    expense = money(expense);
    const netIncome = money(revenue.minus(cost).minus(expense));
    const missingAccounts: string[] = [];

    if (!netIncome.eq(0)) {
      const resultAccount = accounts.find((account) => account.code === '3.1.03.001');
      const accumulatedAccount = accounts.find(
        (account) => account.code === '3.1.02.001',
      );
      if (!resultAccount) missingAccounts.push('3.1.03.001');
      if (!accumulatedAccount) missingAccounts.push('3.1.02.001');
      if (resultAccount && !resultAccount.allowMovements) {
        missingAccounts.push('3.1.03.001 (no permite movimientos)');
      }
      if (accumulatedAccount && !accumulatedAccount.allowMovements) {
        missingAccounts.push('3.1.02.001 (no permite movimientos)');
      }
      if (resultAccount && accumulatedAccount && missingAccounts.length === 0) {
        const amount = netIncome.abs();
        if (netIncome.gt(0)) {
          lines.push({
            accountId: resultAccount.id,
            credit: amount,
            description: `Resultado de la gestión ${fiscalYear.year}`,
          });
          lines.push({
            accountId: resultAccount.id,
            debit: amount,
            description: 'Traspaso a resultados acumulados',
          });
          lines.push({
            accountId: accumulatedAccount.id,
            credit: amount,
            description: 'Traspaso a resultados acumulados',
          });
        } else {
          lines.push({
            accountId: resultAccount.id,
            debit: amount,
            description: `Resultado de la gestión ${fiscalYear.year}`,
          });
          lines.push({
            accountId: resultAccount.id,
            credit: amount,
            description: 'Traspaso a resultados acumulados',
          });
          lines.push({
            accountId: accumulatedAccount.id,
            debit: amount,
            description: 'Traspaso a resultados acumulados',
          });
        }
      }
    }

    return {
      revenue,
      cost,
      expense,
      netIncome,
      lines,
      accounts: accountsWithBalance.sort((a, b) => a.code.localeCompare(b.code)),
      missingAccounts,
    };
  }
}
