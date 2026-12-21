import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@poli-erp/database';
import { ReportsService } from './reports.service';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions, Roles } from '../../shared/decorators/auth.decorators';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private service: ReportsService) {}

  @Get('dashboard')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.DOCTOR,
    Role.NURSE,
    Role.RECEPTION,
    Role.ACCOUNTING,
    Role.PHARMACY,
    Role.LAB,
    Role.IMAGING,
  )
  dashboard(@CurrentUser() user: AuthUser) {
    return this.service.dashboard(user.clinicId, user);
  }

  @Get('appointments/by-date')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTING)
  @RequirePermissions('reports:read')
  byDate(
    @CurrentUser() user: AuthUser,
    @Query('start') start: string,
    @Query('end') end: string,
    @Query('groupBy') groupBy: 'day' | 'week' | 'month' = 'day',
  ) {
    return this.service.byDateRange(
      user.clinicId,
      new Date(start),
      new Date(end),
      groupBy,
    );
  }

  @Get('doctors/productivity')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTING)
  @RequirePermissions('reports:read')
  doctorProductivity(
    @CurrentUser() user: AuthUser,
    @Query('start') start?: string,
    @Query('end') end?: string,
  ) {
    return this.service.doctorProductivity(
      user.clinicId,
      start ? new Date(start) : undefined,
      end ? new Date(end) : undefined,
    );
  }

  @Get('financial')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTING)
  @RequirePermissions('reports:read')
  financial(
    @CurrentUser() user: AuthUser,
    @Query('start') start: string,
    @Query('end') end: string,
  ) {
    return this.service.financial(user.clinicId, new Date(start), new Date(end));
  }

  @Get('clinical')
  @RequirePermissions('reports:read')
  clinical(
    @CurrentUser() user: AuthUser,
    @Query('start') start: string,
    @Query('end') end: string,
  ) {
    return this.service.clinical(user.clinicId, new Date(start), new Date(end));
  }

  @Get('laboratory')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.ACCOUNTING,
    Role.LAB,
    Role.DOCTOR,
  )
  @RequirePermissions('reports:read')
  laboratory(
    @CurrentUser() user: AuthUser,
    @Query('start') start?: string,
    @Query('end') end?: string,
  ) {
    const endDate = end ? new Date(end) : new Date();
    const startDate = start
      ? new Date(start)
      : new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    return this.service.laboratory(user.clinicId, startDate, endDate, user);
  }

  @Get('imaging')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.ACCOUNTING,
    Role.IMAGING,
    Role.DOCTOR,
  )
  @RequirePermissions('reports:read')
  imaging(
    @CurrentUser() user: AuthUser,
    @Query('start') start?: string,
    @Query('end') end?: string,
  ) {
    const endDate = end ? new Date(end) : new Date();
    const startDate = start
      ? new Date(start)
      : new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    return this.service.imaging(user.clinicId, startDate, endDate, user);
  }

  @Get('invoices')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTING)
  @RequirePermissions('reports:read')
  invoices(
    @CurrentUser() user: AuthUser,
    @Query('start') start?: string,
    @Query('end') end?: string,
  ) {
    return this.service.invoices(user.clinicId, {
      start: start ? new Date(start) : undefined,
      end: end ? new Date(end) : undefined,
    });
  }

  @Get('export/patients')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTING)
  @RequirePermissions('reports:export')
  exportPatients() {
    return {
      success: true,
      message: 'Exportar a Excel: ruta configurable - ver SPECS §2.7.5 (Excel, PDF, CSV)',
    };
  }
}
