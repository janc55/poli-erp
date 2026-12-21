import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@poli-erp/database';
import { PatientsService } from './patients.service';
import { CreatePatientDto, UpdatePatientDto } from './dto/patient.dto';
import { PaginationQueryDto } from '../../shared/dto/pagination.dto';
import { sendExcelFile } from '../../shared/excel/excel-import';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions, Roles } from '../../shared/decorators/auth.decorators';

@ApiTags('patients')
@ApiBearerAuth()
@Controller('patients')
export class PatientsController {
  constructor(private service: PatientsService) {}

  @Get()
  @RequirePermissions('patients:read')
  findAll(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.service.findAll(user.clinicId, query, user);
  }

  @Get('search')
  @RequirePermissions('patients:read')
  search(@CurrentUser() user: AuthUser, @Query('q') q: string) {
    return this.service.search(user.clinicId, q ?? '', user);
  }

  @Get('export')
  @Roles(Role.SUPER_ADMIN)
  @RequirePermissions('patients:export')
  async exportPatients(
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.service.exportPatients(user.clinicId, user.id);
    sendExcelFile(res, result.buffer, result.filename);
  }

  @Get(':id')
  @RequirePermissions('patients:read')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user.clinicId, id, user);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.RECEPTION, Role.NURSE)
  @RequirePermissions('patients:write')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePatientDto) {
    if (user.role === 'DOCTOR') {
      throw new ForbiddenException('Los doctores no tienen permiso para registrar nuevos pacientes.');
    }
    return this.service.create(user.clinicId, user.id, dto);
  }

  @Put(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.RECEPTION, Role.NURSE)
  @RequirePermissions('patients:write')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdatePatientDto,
  ) {
    return this.service.update(user.clinicId, user.id, id, dto);
  }

  @Patch(':id/deactivate')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.RECEPTION, Role.NURSE)
  @RequirePermissions('patients:write')
  deactivate(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deactivate(user.clinicId, user.id, id);
  }

  @Get(':id/medical-records')
  @RequirePermissions('medical-records:read')
  medicalRecords(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.medicalRecords(user.clinicId, id, user);
  }

  @Get(':id/appointments')
  @RequirePermissions('appointments:read')
  appointments(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.appointments(user.clinicId, id, user);
  }

  @Get(':id/billing')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.RECEPTION, Role.ACCOUNTING)
  @RequirePermissions('billing:read')
  billing(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.billing(user.clinicId, id, user);
  }

  @Get(':id/timeline')
  @RequirePermissions('patients:read')
  timeline(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.timeline(user.clinicId, id, user);
  }
}
