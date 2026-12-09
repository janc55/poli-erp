import {
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class OpenCashSessionDto {
  @ApiProperty()
  @IsString()
  cashRegisterId!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  openingAmount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CloseCashSessionDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  closingAmount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}
