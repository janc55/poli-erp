import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { PrescriptionsService } from './prescriptions.service';
import { CreatePrescriptionDto } from './dto/prescription.dto';
import { PdfService } from '../../shared/pdf/pdf.service';
import { sendPdf } from '../../shared/pdf/send-pdf';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('prescriptions')
@ApiBearerAuth()
@Controller('prescriptions')
export class PrescriptionsController {
  constructor(
    private service: PrescriptionsService,
    private pdf: PdfService,
  ) {}

  @Get()
  @RequirePermissions('medical-records:read')
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user.clinicId);
  }

  @Get('patient/:patientId')
  @RequirePermissions('medical-records:read')
  byPatient(
    @CurrentUser() user: AuthUser,
    @Param('patientId') patientId: string,
  ) {
    return this.service.findByPatient(user.clinicId, patientId);
  }

  @Get(':id')
  @RequirePermissions('medical-records:read')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user.clinicId, id);
  }

  @Get(':id/pdf')
  @RequirePermissions('medical-records:read')
  async downloadPdf(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const buffer = await this.pdf.prescriptionPdf(user.clinicId, id);
    sendPdf(res, buffer, `receta-${id}.pdf`);
  }

  @Post()
  @RequirePermissions('medical-records:write')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePrescriptionDto) {
    return this.service.create(user.clinicId, user.id, dto);
  }

  @Post(':id/dispense')
  @RequirePermissions('inventory:write')
  dispense(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.dispense(user.clinicId, user.id, id);
  }
}
