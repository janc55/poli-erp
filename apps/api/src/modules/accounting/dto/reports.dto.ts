import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
} from 'class-validator';

export const REPORT_TYPES = [
  'general-ledger',
  'trial-balance',
  'income-statement',
  'balance-sheet',
  'journal-book',
  'closing-summary',
  'receivables',
  'payables',
  'receivables-aging',
  'payables-aging',
  'receipts',
  'cash-vouchers',
] as const;

export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_FORMATS = ['pdf', 'xlsx'] as const;

export type ReportFormat = (typeof REPORT_FORMATS)[number];

export class ReportRangeDto {
  @ApiPropertyOptional({ example: '2026-01-01' })
  @IsOptional()
  @IsDateString()
  start?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsDateString()
  end?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  costCenterId?: string;
}

export class GeneralLedgerQueryDto extends ReportRangeDto {
  @ApiProperty({ description: 'Cuenta contable analítica' })
  @IsString()
  accountId!: string;
}

export class TrialBalanceQueryDto extends ReportRangeDto {}

export class IncomeStatementQueryDto extends ReportRangeDto {}

export class BalanceSheetQueryDto {
  @ApiPropertyOptional({ example: '2026-12-31', default: 'hoy' })
  @IsOptional()
  @IsDateString()
  asOf?: string;
}

export class SummaryQueryDto extends ReportRangeDto {}

export class ExportReportQueryDto extends ReportRangeDto {
  @ApiProperty({ enum: REPORT_TYPES })
  @IsIn(REPORT_TYPES)
  type!: ReportType;

  @ApiProperty({ enum: REPORT_FORMATS })
  @IsIn(REPORT_FORMATS)
  format!: ReportFormat;

  @ApiPropertyOptional({ description: 'Requerido para general-ledger' })
  @IsOptional()
  @IsString()
  accountId?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsDateString()
  asOf?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  year?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  month?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;
}
