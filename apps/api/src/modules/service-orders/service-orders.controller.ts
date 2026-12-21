import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@poli-erp/database';
import type { Response } from 'express';
import { ServiceOrdersService } from './service-orders.service';
import {
  CancelServiceOrderDto,
  CreateServiceOrderDto,
  OriginServiceOrderDto,
  ServiceOrderQueryDto,
} from './dto/service-order.dto';
import { PdfService } from '../../shared/pdf/pdf.service';
import { sendPdf } from '../../shared/pdf/send-pdf';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import {
  RequirePermissions,
  Roles,
} from '../../shared/decorators/auth.decorators';

@ApiTags('service-orders')
@ApiBearerAuth()
@Controller('service-orders')
@Roles(
  Role.SUPER_ADMIN,
  Role.ADMIN,
  Role.DOCTOR,
  Role.NURSE,
  Role.RECEPTION,
  Role.LAB,
  Role.IMAGING,
  Role.PHARMACY,
)
export class ServiceOrdersController {
  constructor(
    private service: ServiceOrdersService,
    private pdf: PdfService,
  ) {}

  @Get()
  @RequirePermissions('service-orders:read')
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() query: ServiceOrderQueryDto,
  ) {
    return this.service.findAll(user.clinicId, query);
  }

  @Get(':id')
  @RequirePermissions('service-orders:read')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user.clinicId, id);
  }

  @Get(':id/pdf')
  @RequirePermissions('service-orders:read')
  async downloadPdf(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const buffer = await this.pdf.serviceOrderPdf(user.clinicId, id);
    sendPdf(res, buffer, `orden-servicio-${id}.pdf`);
  }

  @Post()
  @RequirePermissions('service-orders:write')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateServiceOrderDto) {
    return this.service.create(user.clinicId, user.id, dto);
  }

  @Post('from-appointment/:appointmentId')
  @RequirePermissions('service-orders:write')
  createFromAppointment(
    @CurrentUser() user: AuthUser,
    @Param('appointmentId') appointmentId: string,
    @Body() dto: OriginServiceOrderDto,
  ) {
    return this.service.createFromAppointment(
      user.clinicId,
      user.id,
      appointmentId,
      dto,
    );
  }

  @Post('from-lab-order/:labOrderId')
  @RequirePermissions('service-orders:write')
  createFromLabOrder(
    @CurrentUser() user: AuthUser,
    @Param('labOrderId') labOrderId: string,
    @Body() dto: OriginServiceOrderDto,
  ) {
    return this.service.createFromLabOrder(
      user.clinicId,
      user.id,
      labOrderId,
      dto,
    );
  }

  @Post('from-imaging-order/:imagingOrderId')
  @RequirePermissions('service-orders:write')
  createFromImagingOrder(
    @CurrentUser() user: AuthUser,
    @Param('imagingOrderId') imagingOrderId: string,
    @Body() dto: OriginServiceOrderDto,
  ) {
    return this.service.createFromImagingOrder(
      user.clinicId,
      user.id,
      imagingOrderId,
      dto,
    );
  }

  @Post('from-prescription/:prescriptionId')
  @RequirePermissions('service-orders:write')
  createFromPrescription(
    @CurrentUser() user: AuthUser,
    @Param('prescriptionId') prescriptionId: string,
    @Body() dto: OriginServiceOrderDto,
  ) {
    return this.service.createFromPrescription(
      user.clinicId,
      user.id,
      prescriptionId,
      dto,
    );
  }

  @Post(':id/cancel')
  @RequirePermissions('service-orders:void')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CancelServiceOrderDto,
  ) {
    return this.service.cancel(user.clinicId, user.id, id, dto);
  }
}
