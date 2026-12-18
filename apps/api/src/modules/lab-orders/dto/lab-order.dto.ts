import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  LabOrderPriority,
  LabOrderSource,
  LabValueType,
} from '@poli-erp/database';
import { PaginationQueryDto } from '../../../shared/dto/pagination.dto';

export class LabOrderItemInputDto {
  @ApiProperty()
  @IsString()
  examTypeId!: string;
}

export class CreateLabOrderDto {
  @ApiPropertyOptional({ enum: LabOrderSource })
  @IsOptional()
  @IsEnum(LabOrderSource)
  source?: LabOrderSource;

  @ApiPropertyOptional({ enum: LabOrderPriority })
  @IsOptional()
  @IsEnum(LabOrderPriority)
  priority?: LabOrderPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  patientId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  medicalRecordId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  doctorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  externalDoctorName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  externalClinicName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  externalOrderReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ type: [LabOrderItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => LabOrderItemInputDto)
  items!: LabOrderItemInputDto[];
}

export class LabOrderQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: LabOrderSource })
  @IsOptional()
  @IsEnum(LabOrderSource)
  source?: LabOrderSource;

  @ApiPropertyOptional({ enum: LabOrderPriority })
  @IsOptional()
  @IsEnum(LabOrderPriority)
  priority?: LabOrderPriority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  patientId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  medicalRecordId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  to?: string;
}

export class CollectLabOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  authorizeUnpaid?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  authorizationReason?: string;
}

export class LabResultInputDto {
  @ApiProperty()
  @IsString()
  analyteId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  valueNumeric?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  valueText?: string;
}

export class LabItemResultInputDto {
  @ApiProperty()
  @IsString()
  labOrderItemId!: string;

  @ApiPropertyOptional({ type: [LabResultInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LabResultInputDto)
  results?: LabResultInputDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resultNotes?: string;
}

export class RecordLabResultsDto {
  @ApiProperty({ type: [LabItemResultInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => LabItemResultInputDto)
  items!: LabItemResultInputDto[];
}

export class CorrectLabItemResultsDto {
  @ApiProperty()
  @IsString()
  reason!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resultNotes?: string;

  @ApiProperty({ type: [LabResultInputDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LabResultInputDto)
  results!: LabResultInputDto[];
}

export class ValidateLabOrderDto {
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  itemIds?: string[];
}

export class CancelLabOrderDto {
  @ApiProperty()
  @IsString()
  reason!: string;
}

export class DeliverLabOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  method?: string;
}

export class LabAnalyteDto {
  @ApiProperty()
  @IsString()
  code!: string;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiPropertyOptional({ enum: LabValueType })
  @IsOptional()
  @IsEnum(LabValueType)
  valueType?: LabValueType;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  referenceMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  referenceMax?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referenceText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  criticalMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  criticalMax?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class LabExamSupplyDto {
  @ApiProperty()
  @IsString()
  productId!: string;

  @ApiProperty({ default: 1 })
  @IsInt()
  @Min(1)
  quantity!: number;
}

export class CreateLabExamTypeDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  loincCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sampleType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  method?: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  price!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  turnaroundHours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresMedicalOrder?: boolean;

  @ApiProperty({ type: [LabAnalyteDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => LabAnalyteDto)
  analytes!: LabAnalyteDto[];

  @ApiPropertyOptional({ type: [LabExamSupplyDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LabExamSupplyDto)
  supplies?: LabExamSupplyDto[];
}

export class UpdateLabExamTypeDto extends PartialType(CreateLabExamTypeDto) {}
