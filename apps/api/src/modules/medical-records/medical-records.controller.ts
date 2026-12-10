import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { MedicalRecordsService } from './medical-records.service';
import {
  CreateMedicalRecordDto,
  SignMedicalRecordDto,
  UpdateMedicalRecordDto,
} from './dto/medical-record.dto';
import { PdfService } from '../../shared/pdf/pdf.service';
import { sendPdf } from '../../shared/pdf/send-pdf';
import { PaginationQueryDto } from '../../shared/dto/pagination.dto';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('medical-records')
@ApiBearerAuth()
@Controller('medical-records')
export class MedicalRecordsController {
  constructor(
    private service: MedicalRecordsService,
    private pdf: PdfService,
  ) {}

  @Get()
  @RequirePermissions('medical-records:read')
  findAll(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.service.findAll(user.clinicId, query, user);
  }

  @Get('patient/:patientId')
  @RequirePermissions('medical-records:read')
  findByPatient(
    @CurrentUser() user: AuthUser,
    @Param('patientId') patientId: string,
  ) {
    return this.service.findByPatient(user.clinicId, patientId, user);
  }

  @Get(':id')
  @RequirePermissions('medical-records:read')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user.clinicId, id, user);
  }

  @Get(':id/versions')
  @RequirePermissions('medical-records:read')
  versions(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.versions(user.clinicId, id, user);
  }

  @Get(':id/pdf')
  @RequirePermissions('medical-records:read')
  async downloadPdf(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    await this.service.findOne(user.clinicId, id, user);
    const buffer = await this.pdf.medicalRecordPdf(user.clinicId, id);
    sendPdf(res, buffer, `informe-${id}.pdf`);
  }

  @Post()
  @RequirePermissions('medical-records:write')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateMedicalRecordDto) {
    return this.service.create(user.clinicId, user.id, dto, user);
  }

  @Put(':id')
  @RequirePermissions('medical-records:write')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateMedicalRecordDto,
  ) {
    return this.service.update(user.clinicId, user.id, id, dto, user);
  }

  @Patch(':id/sign')
  @RequirePermissions('medical-records:write')
  sign(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: SignMedicalRecordDto,
  ) {
    return this.service.sign(user.clinicId, user.id, id, dto.signatureUrl, user);
  }

  @Patch(':id/deactivate')
  @RequirePermissions('medical-records:write')
  deactivate(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deactivate(user.clinicId, user.id, id, user);
  }
}
