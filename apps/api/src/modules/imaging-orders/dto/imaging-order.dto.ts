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
  IsUrl,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  ImagingModality,
  ImagingOrderPriority,
  ImagingOrderSource,
} from '@poli-erp/database';
import { PaginationQueryDto } from '../../../shared/dto/pagination.dto';

export class ImagingOrderItemInputDto {
  @ApiProperty()
  @IsString()
  studyTypeId!: string;
}

export class CreateImagingOrderDto {
  @ApiPropertyOptional({ enum: ImagingOrderSource })
  @IsOptional()
  @IsEnum(ImagingOrderSource)
  source?: ImagingOrderSource;

  @ApiPropertyOptional({ enum: ImagingOrderPriority })
  @IsOptional()
  @IsEnum(ImagingOrderPriority)
  priority?: ImagingOrderPriority;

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
  clinicalIndication?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ type: [ImagingOrderItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ImagingOrderItemInputDto)
  items!: ImagingOrderItemInputDto[];
}

export class ImagingOrderQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ImagingOrderSource })
  @IsOptional()
  @IsEnum(ImagingOrderSource)
  source?: ImagingOrderSource;

  @ApiPropertyOptional({ enum: ImagingOrderPriority })
  @IsOptional()
  @IsEnum(ImagingOrderPriority)
  priority?: ImagingOrderPriority;

  @ApiPropertyOptional({ enum: ImagingModality })
  @IsOptional()
  @IsEnum(ImagingModality)
  modality?: ImagingModality;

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

export class ImagingSafetyChecklistDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  pregnancyScreened?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allergiesReviewed?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  consentSigned?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  contrastAdministered?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class AcquireImagingItemDto {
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

  @ApiPropertyOptional({ type: ImagingSafetyChecklistDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ImagingSafetyChecklistDto)
  safetyChecklist?: ImagingSafetyChecklistDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  externalStudyUrl?: string;
}

export class SaveImagingReportDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  technique?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  findings?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  impression?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  recommendation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reportNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  externalStudyUrl?: string;
}

export class ValidateImagingOrderDto {
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  itemIds?: string[];
}

export class CorrectImagingReportDto extends SaveImagingReportDto {
  @ApiProperty()
  @IsString()
  reason!: string;
}

export class CancelImagingOrderDto {
  @ApiProperty()
  @IsString()
  reason!: string;
}

export class DeliverImagingOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  method?: string;
}

export class ImagingStudySupplyDto {
  @ApiProperty()
  @IsString()
  productId!: string;

  @ApiProperty({ default: 1 })
  @IsInt()
  @Min(1)
  quantity!: number;
}

export class CreateImagingStudyTypeDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional({ enum: ImagingModality })
  @IsOptional()
  @IsEnum(ImagingModality)
  modality?: ImagingModality;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bodyPart?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  preparationInstructions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  durationMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  turnaroundHours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresMedicalOrder?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresContrast?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresPregnancyCheck?: boolean;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  price!: number;

  @ApiPropertyOptional({ type: [ImagingStudySupplyDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImagingStudySupplyDto)
  supplies?: ImagingStudySupplyDto[];
}

export class UpdateImagingStudyTypeDto extends PartialType(
  CreateImagingStudyTypeDto,
) {}
