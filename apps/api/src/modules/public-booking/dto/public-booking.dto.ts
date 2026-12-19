import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Gender } from '@poli-erp/database';

export class PublicAvailabilityQueryDto {
  @ApiProperty()
  @IsString()
  doctorId!: string;

  @ApiProperty({ example: '2026-12-22' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La fecha debe tener el formato YYYY-MM-DD',
  })
  date!: string;
}

export class PublicDoctorsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  specialtyId?: string;
}

export class CreatePublicBookingDto {
  @ApiProperty()
  @IsString()
  doctorId!: string;

  @ApiProperty()
  @IsString()
  specialtyId!: string;

  @ApiProperty()
  @IsDateString()
  dateTime!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  dni!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  firstName!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  lastName!: string;

  @ApiProperty()
  @IsDateString()
  birthDate!: string;

  @ApiProperty({ enum: Gender })
  @IsEnum(Gender)
  gender!: Gender;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  phone!: string;

  @ApiProperty()
  @IsEmail()
  email!: string;

  /**
   * Campo trampa para bots. Si viene completo, la solicitud se rechaza.
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  website?: string;
}
