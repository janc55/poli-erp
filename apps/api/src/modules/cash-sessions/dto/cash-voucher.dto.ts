import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CashVoucherType } from '@poli-erp/database';

export class CreateCashVoucherDto {
  @ApiProperty({ enum: CashVoucherType })
  @IsEnum(CashVoucherType)
  type!: CashVoucherType;

  @ApiProperty()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount!: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  beneficiary!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  concept!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;
}

export class VoidCashVoucherDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  reason!: string;
}
