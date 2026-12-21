import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional } from 'class-validator';

export const REPORT_EXPORT_TYPES = [
  'appointments-by-date',
  'doctor-productivity',
  'financial',
  'clinical',
  'laboratory',
  'imaging',
  'invoices',
] as const;

export type ReportExportType = (typeof REPORT_EXPORT_TYPES)[number];

export class ExportOperationalReportDto {
  @ApiProperty({ enum: REPORT_EXPORT_TYPES })
  @IsIn(REPORT_EXPORT_TYPES)
  type!: ReportExportType;

  @ApiPropertyOptional({ example: '2026-01-01' })
  @IsOptional()
  @IsDateString()
  start?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsDateString()
  end?: string;

  @ApiPropertyOptional({ enum: ['day', 'week', 'month'], default: 'day' })
  @IsOptional()
  @IsIn(['day', 'week', 'month'])
  groupBy?: 'day' | 'week' | 'month';
}
