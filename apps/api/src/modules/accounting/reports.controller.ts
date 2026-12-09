import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AccountingReportsService } from './reports.service';
import { AccountingExportService } from './export.service';
import {
  BalanceSheetQueryDto,
  ExportReportQueryDto,
  GeneralLedgerQueryDto,
  IncomeStatementQueryDto,
  SummaryQueryDto,
  TrialBalanceQueryDto,
} from './dto/reports.dto';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('accounting-reports')
@ApiBearerAuth()
@Controller('accounting/reports')
export class AccountingReportsController {
  constructor(
    private reports: AccountingReportsService,
    private exporter: AccountingExportService,
  ) {}

  @Get('general-ledger')
  @RequirePermissions('accounting:read')
  generalLedger(
    @CurrentUser() user: AuthUser,
    @Query() query: GeneralLedgerQueryDto,
  ) {
    return this.reports.generalLedger(user.clinicId, query);
  }

  @Get('trial-balance')
  @RequirePermissions('accounting:read')
  trialBalance(
    @CurrentUser() user: AuthUser,
    @Query() query: TrialBalanceQueryDto,
  ) {
    return this.reports.trialBalance(user.clinicId, query);
  }

  @Get('income-statement')
  @RequirePermissions('accounting:read')
  incomeStatement(
    @CurrentUser() user: AuthUser,
    @Query() query: IncomeStatementQueryDto,
  ) {
    return this.reports.incomeStatement(user.clinicId, query);
  }

  @Get('balance-sheet')
  @RequirePermissions('accounting:read')
  balanceSheet(
    @CurrentUser() user: AuthUser,
    @Query() query: BalanceSheetQueryDto,
  ) {
    return this.reports.balanceSheet(user.clinicId, query);
  }

  @Get('summary')
  @RequirePermissions('accounting:read')
  summary(
    @CurrentUser() user: AuthUser,
    @Query() query: SummaryQueryDto,
  ) {
    return this.reports.summary(user.clinicId, query);
  }

  @Get('export')
  @RequirePermissions('accounting:export')
  async export(
    @CurrentUser() user: AuthUser,
    @Query() query: ExportReportQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.exporter.export(user.clinicId, query);
    res.set({
      'Content-Type': result.contentType,
      'Content-Disposition': `attachment; filename="${result.filename}"`,
      'Content-Length': String(result.buffer.length),
      'Cache-Control': 'no-store',
    });
    res.send(result.buffer);
  }
}
