import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AccountType,
  NormalBalance,
  AccountingEventCode,
} from '@poli-erp/database';

const toBoolean = ({ value }: { value: unknown }) =>
  value === true || value === 'true' || value === '1';

export class AccountQueryDto {
  @ApiPropertyOptional({ enum: AccountType })
  @IsOptional()
  @IsEnum(AccountType)
  type?: AccountType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  allowMovements?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Devuelve lista plana en lugar de árbol' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  flat?: boolean;
}

export class CreateAccountDto {
  @ApiProperty({ example: '1.1.01.003' })
  @IsString()
  @Matches(/^\d+(\.\d+)*$/, {
    message: 'El código debe estar separado por puntos, ej. 1.1.01.003',
  })
  code!: string;

  @ApiProperty({ example: 'Caja Moneda Extranjera' })
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  parentId?: string;

  @ApiProperty({ enum: AccountType })
  @IsEnum(AccountType)
  type!: AccountType;

  @ApiPropertyOptional({ enum: NormalBalance })
  @IsOptional()
  @IsEnum(NormalBalance)
  normalBalance?: NormalBalance;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  allowMovements?: boolean;
}

export class UpdateAccountDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowMovements?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateCostCenterDto {
  @ApiProperty({ example: 'CC-QUI' })
  @IsString()
  code!: string;

  @ApiProperty()
  @IsString()
  name!: string;
}

export class UpdateMappingDto {
  @ApiProperty()
  @IsString()
  debitAccountId!: string;

  @ApiProperty()
  @IsString()
  creditAccountId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateFiscalYearDto {
  @ApiProperty({ example: 2027 })
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;
}

export class PeriodActionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class MappingItemDto {
  @ApiProperty({ enum: AccountingEventCode })
  @IsEnum(AccountingEventCode)
  eventCode!: AccountingEventCode;

  @ApiProperty()
  @IsString()
  debitAccountId!: string;

  @ApiProperty()
  @IsString()
  creditAccountId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateMappingsDto {
  @ApiProperty({ type: [MappingItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  mappings!: MappingItemDto[];
}
