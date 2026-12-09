import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountType } from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import {
  CreateBankAccountDto,
  ReconcileBankAccountDto,
} from './dto/receivables.dto';
import { dateOnly, decimal, money } from './accounting.utils';

@Injectable()
export class BankAccountsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async findAll(clinicId: string) {
    const data = await this.prisma.bankAccount.findMany({
      where: { clinicId, isActive: true },
      include: {
        account: { select: { id: true, code: true, name: true } },
        reconciliations: {
          orderBy: { periodEnd: 'desc' },
          take: 5,
        },
      },
      orderBy: { bankName: 'asc' },
    });
    return { success: true, data };
  }

  async create(clinicId: string, userId: string, dto: CreateBankAccountDto) {
    const account = await this.prisma.account.findFirst({
      where: { id: dto.accountId, clinicId },
    });
    if (!account) throw new NotFoundException('Cuenta contable no encontrada');
    if (account.type !== AccountType.ASSET || !account.allowMovements) {
      throw new BadRequestException(
        'La cuenta vinculada debe ser de activo y permitir movimientos',
      );
    }

    const existing = await this.prisma.bankAccount.findFirst({
      where: { clinicId, accountNumber: dto.accountNumber },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('El número de cuenta ya está registrado');
    }

    const bank = await this.prisma.bankAccount.create({
      data: {
        clinicId,
        accountId: account.id,
        bankName: dto.bankName,
        accountNumber: dto.accountNumber,
        currency: dto.currency ?? 'BOB',
        currentBalance: money(decimal(dto.currentBalance ?? 0)),
      },
      include: {
        account: { select: { id: true, code: true, name: true } },
      },
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'BankAccount',
      entityId: bank.id,
      newData: bank,
    });

    return { success: true, data: bank };
  }

  async reconcile(
    clinicId: string,
    userId: string,
    id: string,
    dto: ReconcileBankAccountDto,
  ) {
    const bank = await this.prisma.bankAccount.findFirst({
      where: { id, clinicId },
    });
    if (!bank) throw new NotFoundException('Cuenta bancaria no encontrada');

    const statementBalance = money(decimal(dto.statementBalance));
    const bookBalance = money(
      decimal(dto.bookBalance ?? bank.currentBalance),
    );
    const difference = money(statementBalance.minus(bookBalance));

    const reconciliation = await this.prisma.bankReconciliation.create({
      data: {
        bankAccountId: id,
        clinicId,
        periodEnd: dateOnly(dto.periodEnd),
        statementBalance,
        bookBalance,
        difference,
        notes: dto.notes,
        reconciledById: userId,
      },
    });

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'BankReconciliation',
      entityId: reconciliation.id,
      newData: reconciliation,
    });

    return { success: true, data: reconciliation };
  }

  async reconciliations(clinicId: string, id: string) {
    const bank = await this.prisma.bankAccount.findFirst({
      where: { id, clinicId },
      select: { id: true },
    });
    if (!bank) throw new NotFoundException('Cuenta bancaria no encontrada');

    const data = await this.prisma.bankReconciliation.findMany({
      where: { bankAccountId: id, clinicId },
      orderBy: { periodEnd: 'desc' },
    });
    return { success: true, data };
  }
}
