import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class Cie10DiagnosisDto {
  @ApiProperty()
  @IsString()
  cie10CodeId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  isPrimary?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class VitalSignsDto {
  @ApiPropertyOptional({ example: '120/80' })
  @IsOptional()
  @IsString({ message: 'La presión arterial debe ser texto' })
  bloodPressure?: string;

  @ApiPropertyOptional({ example: 120 })
  @IsOptional()
  @IsNumber({}, { message: 'La presión sistólica debe ser un número' })
  @Min(50, { message: 'La presión sistólica no puede ser menor que 50' })
  @Max(300, { message: 'La presión sistólica no puede ser mayor que 300' })
  bloodPressureSystolic?: number;

  @ApiPropertyOptional({ example: 80 })
  @IsOptional()
  @IsNumber({}, { message: 'La presión diastólica debe ser un número' })
  @Min(20, { message: 'La presión diastólica no puede ser menor que 20' })
  @Max(200, { message: 'La presión diastólica no puede ser mayor que 200' })
  bloodPressureDiastolic?: number;

  @ApiPropertyOptional({ example: 72 })
  @IsOptional()
  @IsNumber({}, { message: 'La frecuencia cardíaca debe ser un número' })
  @Min(20, { message: 'La frecuencia cardíaca no puede ser menor que 20' })
  @Max(250, { message: 'La frecuencia cardíaca no puede ser mayor que 250' })
  heartRate?: number;

  @ApiPropertyOptional({ example: 36.5 })
  @IsOptional()
  @IsNumber({}, { message: 'La temperatura debe ser un número' })
  @Min(30, { message: 'La temperatura no puede ser menor que 30' })
  @Max(45, { message: 'La temperatura no puede ser mayor que 45' })
  temperature?: number;

  @ApiPropertyOptional({ example: 16 })
  @IsOptional()
  @IsNumber({}, { message: 'La frecuencia respiratoria debe ser un número' })
  @Min(5, { message: 'La frecuencia respiratoria no puede ser menor que 5' })
  @Max(80, { message: 'La frecuencia respiratoria no puede ser mayor que 80' })
  respiratoryRate?: number;

  @ApiPropertyOptional({ example: 98 })
  @IsOptional()
  @IsNumber({}, { message: 'La saturación de oxígeno debe ser un número' })
  @Min(0, { message: 'La saturación de oxígeno no puede ser menor que 0' })
  @Max(100, { message: 'La saturación de oxígeno no puede ser mayor que 100' })
  oxygenSaturation?: number;

  @ApiPropertyOptional({ example: 70.5 })
  @IsOptional()
  @IsNumber({}, { message: 'El peso debe ser un número' })
  @Min(0.1, { message: 'El peso debe ser mayor que 0' })
  @Max(500, { message: 'El peso no puede ser mayor que 500' })
  weight?: number;

  @ApiPropertyOptional({ example: 170 })
  @IsOptional()
  @IsNumber({}, { message: 'La talla debe ser un número' })
  @Min(0.1, { message: 'La talla debe ser mayor que 0' })
  @Max(300, { message: 'La talla no puede ser mayor que 300' })
  height?: number;

  @ApiPropertyOptional({ example: 24.4 })
  @IsOptional()
  @IsNumber({}, { message: 'El IMC debe ser un número' })
  @Min(1, { message: 'El IMC no puede ser menor que 1' })
  @Max(100, { message: 'El IMC no puede ser mayor que 100' })
  bmi?: number;
}

export class CreateMedicalRecordDto {
  @ApiProperty()
  @IsString()
  patientId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  appointmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  visitDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  anamnesis?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  personalHistory?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  familyHistory?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  allergies?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  medications?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  physicalExam?: string;

  @ApiPropertyOptional({ type: VitalSignsDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => VitalSignsDto)
  vitalSigns?: VitalSignsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  treatment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ type: [Cie10DiagnosisDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Cie10DiagnosisDto)
  diagnoses?: Cie10DiagnosisDto[];

  @ApiPropertyOptional({ description: 'Si es true, marca la cita como COMPLETED y el turno como DONE' })
  @IsOptional()
  @IsBoolean()
  completeConsultation?: boolean;
}

export class UpdateMedicalRecordDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({
    description: 'Motivo del cambio para el historial de versiones',
  })
  @IsOptional()
  @IsString()
  changeReason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  anamnesis?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  personalHistory?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  familyHistory?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  allergies?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  medications?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  physicalExam?: string;

  @ApiPropertyOptional({ type: VitalSignsDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => VitalSignsDto)
  vitalSigns?: VitalSignsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  treatment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ type: [Cie10DiagnosisDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Cie10DiagnosisDto)
  diagnoses?: Cie10DiagnosisDto[];
}

export class SignMedicalRecordDto {
  @ApiProperty()
  @IsString()
  signatureUrl!: string;
}
