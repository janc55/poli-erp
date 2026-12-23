import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Role } from '@poli-erp/database';

export class DoctorScheduleDto {
  @ApiProperty({ description: '0=Dom, 6=Sáb' })
  @IsInt()
  dayOfWeek!: number;

  @ApiProperty({ example: '08:00' })
  @IsString()
  startTime!: string;

  @ApiProperty({ example: '13:00' })
  @IsString()
  endTime!: string;

  @ApiProperty({ default: 30 })
  @IsOptional()
  @IsInt()
  slotMinutes?: number;
}

export class CreateUserDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ minLength: 8, description: 'Obligatoria si no se envía correo de bienvenida' })
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  @ApiPropertyOptional({
    default: false,
    description:
      'Genera una contraseña temporal si no se envía password, envía el correo de bienvenida y obliga a cambiarla al primer inicio de sesión.',
  })
  @IsOptional()
  @IsBoolean()
  sendWelcomeEmail?: boolean;

  @ApiProperty()
  @IsString()
  firstName!: string;

  @ApiProperty()
  @IsString()
  lastName!: string;

  @ApiProperty()
  @IsString()
  dni!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ enum: Role })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  licenseNumber?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  specialtyIds?: string[];

  @ApiPropertyOptional({ type: [DoctorScheduleDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DoctorScheduleDto)
  schedules?: DoctorScheduleDto[];
}

export class UpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dni?: string;

  @ApiPropertyOptional({ minLength: 8 })
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ enum: Role })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  licenseNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  biography?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  specialtyIds?: string[];
}

export class AssignSpecialtiesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  specialtyIds!: string[];
}

export class SetSchedulesDto {
  @ApiProperty({ type: [DoctorScheduleDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DoctorScheduleDto)
  schedules!: DoctorScheduleDto[];
}
