import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ServiceOrderSource,
  ServiceOrderStatus,
} from '@poli-erp/database';
import { PaginationQueryDto } from '../../../shared/dto/pagination.dto';

export class CreateServiceOrderItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  serviceCatalogItemId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  productId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  labExamTypeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imagingStudyTypeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ default: 1 })
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discount?: number;
}

export class CreateServiceOrderDto {
  @ApiProperty()
  @IsString()
  patientId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  appointmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  medicalRecordId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  labOrderId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imagingOrderId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  prescriptionId?: string;

  @ApiPropertyOptional({ enum: ServiceOrderSource })
  @IsOptional()
  @IsEnum(ServiceOrderSource)
  source?: ServiceOrderSource;

  @ApiProperty({ type: [CreateServiceOrderItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateServiceOrderItemDto)
  items!: CreateServiceOrderItemDto[];

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discount?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  insuranceCovered?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class OriginServiceOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  serviceCatalogItemId?: string;

  @ApiPropertyOptional({ type: [CreateServiceOrderItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateServiceOrderItemDto)
  items?: CreateServiceOrderItemDto[];

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discount?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  insuranceCovered?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CancelServiceOrderDto {
  @ApiProperty()
  @IsString()
  reason!: string;
}

export class ServiceOrderQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ServiceOrderStatus })
  @IsOptional()
  @IsEnum(ServiceOrderStatus)
  declare status?: ServiceOrderStatus;

  @ApiPropertyOptional({ enum: ServiceOrderSource })
  @IsOptional()
  @IsEnum(ServiceOrderSource)
  source?: ServiceOrderSource;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  patientId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;
}
