import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  JournalEntryStatus,
  Prisma,
  VoucherCategory,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';
import {
  CreateJournalEntryDto,
  JournalEntryQueryDto,
  ReverseJournalEntryDto,
  UpdateJournalEntryDto,
} from './dto/journal-entry.dto';
import {
  dateOnly,
  findOpenPeriod,
  nextEntryNumber,
  normalizeJournalLines,
} from './accounting.utils';

const entryInclude = {
  fiscalPeriod: {
    select: { id: true, name: true, status: true },
  },
  createdBy: { select: { id: true, firstName: true, lastName: true } },
  postedBy: { select: { id: true, firstName: true, lastName: true } },
  lines: {
    include: {
      account: { select: { id: true, code: true, name: true } },
      costCenter: { select: { id: true, code: true, name: true } },
    },
    orderBy: { lineNumber: 'asc' as const },
  },
} satisfies Prisma.JournalEntryInclude;

@Injectable()
export class JournalEntriesService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private sequences: DocumentSequenceService,
  ) {}

  async findAll(clinicId: string, query: JournalEntryQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.JournalEntryWhereInput = {
      clinicId,
      ...(query.category && { category: query.category }),
      ...(query.status && { status: query.status }),
      ...(query.accountId && {
        lines: { some: { accountId: query.accountId } },
      }),
      ...(query.search && {
        OR: [
          {
            entryNumber: { contains: query.search, mode: 'insensitive' },
          },
          { description: { contains: query.search, mode: 'insensitive' } },
          { reference: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
      ...((query.startDate || query.endDate) && {
        entryDate: {
          ...(query.startDate && { gte: dateOnly(query.startDate) }),
          ...(query.endDate && { lte: dateOnly(query.endDate) }),
        },
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.journalEntry.findMany({
        where,
        skip,
        take: limit,
        include: entryInclude,
        orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
      }),
      this.prisma.journalEntry.count({ where }),
    ]);

    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(clinicId: string, id: string) {
    const entry = await this.prisma.journalEntry.findFirst({
      where: { id, clinicId },
      include: entryInclude,
    });
    if (!entry) throw new NotFoundException('Asiento contable no encontrado');
    return { success: true, data: entry };
  }

  async create(
    clinicId: string,
    userId: string,
    dto: CreateJournalEntryDto,
  ) {
    const entryDate = dateOnly(dto.entryDate);

    return this.prisma.$transaction(async (tx) => {
      const normalized = await normalizeJournalLines(
        tx,
        clinicId,
        dto.lines,
      );
      const period = await findOpenPeriod(tx, clinicId, entryDate);
      const entryNumber = await nextEntryNumber(
        tx,
        this.sequences,
        clinicId,
        dto.category,
      );

      const posted = dto.post === true;
      const entry = await tx.journalEntry.create({
        data: {
          clinicId,
          fiscalPeriodId: period.id,
          entryNumber,
          category: dto.category,
          entryDate,
          description: dto.description.trim(),
          reference: dto.reference,
          sourceType: dto.sourceType ?? 'MANUAL',
          sourceId: dto.sourceId,
          status: posted
            ? JournalEntryStatus.POSTED
            : JournalEntryStatus.DRAFT,
          totalDebit: normalized.totalDebit,
          totalCredit: normalized.totalCredit,
          createdById: userId,
          postedById: posted ? userId : null,
          postedAt: posted ? new Date() : null,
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
        include: entryInclude,
      });

      await this.audit.log(
        {
          userId,
          action: 'CREATE',
          entity: 'JournalEntry',
          entityId: entry.id,
          newData: entry,
        },
        tx,
      );

      return { success: true, data: entry };
    });
  }

  async update(
    clinicId: string,
    userId: string,
    id: string,
    dto: UpdateJournalEntryDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.journalEntry.findFirst({
        where: { id, clinicId },
        include: { lines: true },
      });
      if (!entry) throw new NotFoundException('Asiento contable no encontrado');
      if (entry.status !== JournalEntryStatus.DRAFT) {
        throw new BadRequestException(
          'Solo los asientos en borrador pueden editarse',
        );
      }

      const entryDate = dto.entryDate ? dateOnly(dto.entryDate) : entry.entryDate;
      const period = await findOpenPeriod(tx, clinicId, entryDate);

      let normalized: {
        lines: Array<{
          accountId: string;
          costCenterId: string | null;
          description: string | null;
          debit: Prisma.Decimal;
          credit: Prisma.Decimal;
        }>;
        totalDebit: Prisma.Decimal;
        totalCredit: Prisma.Decimal;
      } | null = null;

      if (dto.lines) {
        normalized = await normalizeJournalLines(tx, clinicId, dto.lines);
      }

      const updateData: Prisma.JournalEntryUpdateInput = {
        entryDate,
        fiscalPeriod: { connect: { id: period.id } },
        ...(dto.description !== undefined && {
          description: dto.description.trim(),
        }),
        ...(dto.reference !== undefined && { reference: dto.reference }),
        ...(normalized && {
          totalDebit: normalized.totalDebit,
          totalCredit: normalized.totalCredit,
          lines: {
            deleteMany: {},
            create: normalized.lines.map((line, index) => ({
              lineNumber: index + 1,
              accountId: line.accountId,
              costCenterId: line.costCenterId,
              description: line.description,
              debit: line.debit,
              credit: line.credit,
            })),
          },
        }),
      };

      const updated = await tx.journalEntry.update({
        where: { id },
        data: updateData,
        include: entryInclude,
      });

      await this.audit.log(
        {
          userId,
          action: 'UPDATE',
          entity: 'JournalEntry',
          entityId: id,
          oldData: entry,
          newData: updated,
        },
        tx,
      );

      return { success: true, data: updated };
    });
  }

  async post(clinicId: string, userId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.journalEntry.findFirst({
        where: { id, clinicId },
        include: { lines: true },
      });
      if (!entry) throw new NotFoundException('Asiento contable no encontrado');
      if (entry.status !== JournalEntryStatus.DRAFT) {
        throw new BadRequestException(
          'Solo los asientos en borrador pueden contabilizarse',
        );
      }

      const normalized = await normalizeJournalLines(
        tx,
        clinicId,
        entry.lines.map((line) => ({
          accountId: line.accountId,
          costCenterId: line.costCenterId ?? undefined,
          description: line.description ?? undefined,
          debit: line.debit,
          credit: line.credit,
        })),
      );
      const period = await findOpenPeriod(tx, clinicId, entry.entryDate);

      const posted = await tx.journalEntry.update({
        where: { id },
        data: {
          status: JournalEntryStatus.POSTED,
          fiscalPeriodId: period.id,
          totalDebit: normalized.totalDebit,
          totalCredit: normalized.totalCredit,
          postedById: userId,
          postedAt: new Date(),
        },
        include: entryInclude,
      });

      await this.audit.log(
        {
          userId,
          action: 'UPDATE',
          entity: 'JournalEntry',
          entityId: id,
          oldData: entry,
          newData: posted,
        },
        tx,
      );

      return { success: true, data: posted };
    });
  }

  async reverse(
    clinicId: string,
    userId: string,
    id: string,
    dto: ReverseJournalEntryDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`journal:${id}`}), 0)`;

      const entry = await tx.journalEntry.findFirst({
        where: { id, clinicId },
        include: { lines: true },
      });
      if (!entry) throw new NotFoundException('Asiento contable no encontrado');
      if (entry.status === JournalEntryStatus.DRAFT) {
        throw new BadRequestException(
          'Un borrador no se revierte; edítalo o elimínalo',
        );
      }
      if (
        entry.status === JournalEntryStatus.REVERSED ||
        entry.reversedEntryId
      ) {
        throw new BadRequestException('El asiento ya fue revertido');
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
          description: `Reversión de ${entry.entryNumber}: ${dto.reason.trim()}`,
          reference: entry.entryNumber,
          sourceType: entry.sourceType,
          sourceId: entry.sourceId,
          status: JournalEntryStatus.POSTED,
          totalDebit: normalized.totalDebit,
          totalCredit: normalized.totalCredit,
          createdById: userId,
          postedById: userId,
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
        include: entryInclude,
      });

      const original = await tx.journalEntry.update({
        where: { id },
        data: {
          status: JournalEntryStatus.REVERSED,
          reversedEntryId: reversal.id,
        },
        include: entryInclude,
      });

      await this.audit.log(
        {
          userId,
          action: 'OTHER',
          entity: 'JournalEntry',
          entityId: id,
          oldData: entry,
          newData: { original, reversal, reason: dto.reason },
        },
        tx,
      );

      return { success: true, data: reversal, original };
    });
  }

  async remove(clinicId: string, userId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.journalEntry.findFirst({
        where: { id, clinicId },
        include: entryInclude,
      });
      if (!entry) throw new NotFoundException('Asiento contable no encontrado');
      if (entry.status !== JournalEntryStatus.DRAFT) {
        throw new BadRequestException(
          'Solo los asientos en borrador pueden eliminarse',
        );
      }

      await tx.journalEntry.delete({ where: { id } });
      await this.audit.log(
        {
          userId,
          action: 'DELETE',
          entity: 'JournalEntry',
          entityId: id,
          oldData: entry,
        },
        tx,
      );

      return { success: true, message: 'Asiento eliminado' };
    });
  }
}
