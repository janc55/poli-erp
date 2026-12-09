import { Body, Controller, Get, Param, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { LabOrdersService } from './lab-orders.service';
import {
  CreateLabOrderDto,
  RecordResultDto,
} from './dto/lab-order.dto';
import { PdfService } from '../../shared/pdf/pdf.service';
import { sendPdf } from '../../shared/pdf/send-pdf';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('lab-orders')
@ApiBearerAuth()
@Controller('lab-orders')
export class LabOrdersController {
  constructor(
    private service: LabOrdersService,
    private pdf: PdfService,
  ) {}

  @Get()
  @RequirePermissions('medical-records:read')
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user.clinicId);
  }

  @Get('pending')
  @RequirePermissions('medical-records:read')
  pending(@CurrentUser() user: AuthUser) {
    return this.service.pending(user.clinicId);
  }

  @Get('exam-types')
  @RequirePermissions('medical-records:read')
  examTypes() {
    return this.service.examTypes();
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
    const buffer = await this.pdf.labOrderPdf(user.clinicId, id);
    sendPdf(res, buffer, `laboratorio-${id}.pdf`);
  }

  @Post()
  @RequirePermissions('medical-records:write')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLabOrderDto) {
    return this.service.create(user.clinicId, user.id, dto);
  }

  @Post(':id/results')
  @RequirePermissions('medical-records:write')
  recordResults(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: RecordResultDto,
  ) {
    return this.service.recordResults(user.clinicId, user.id, id, dto);
  }
}
