import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AccountingEventCode, Role } from '@poli-erp/database';
import { AccountingService } from './accounting.service';
import {
  AccountQueryDto,
  CreateAccountDto,
  CreateCostCenterDto,
  CreateFiscalYearDto,
  PeriodActionDto,
  UpdateAccountDto,
  UpdateMappingDto,
  UpdateMappingsDto,
} from './dto/accounting.dto';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import {
  RequirePermissions,
  Roles,
} from '../../shared/decorators/auth.decorators';

@ApiTags('accounting')
@ApiBearerAuth()
@Controller('accounting')
export class AccountingController {
  constructor(private service: AccountingService) {}

  @Get('accounts')
  @RequirePermissions('accounting:read')
  getAccounts(
    @CurrentUser() user: AuthUser,
    @Query() query: AccountQueryDto,
  ) {
    return this.service.getAccounts(user.clinicId, query);
  }

  @Post('accounts')
  @RequirePermissions('accounting:write')
  createAccount(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateAccountDto,
  ) {
    return this.service.createAccount(user.clinicId, user.id, dto);
  }

  @Post('accounts/seed-default')
  @RequirePermissions('accounting:write')
  seedDefault(@CurrentUser() user: AuthUser) {
    return this.service.seedDefaultAccounts(user.clinicId, user.id);
  }

  @Put('accounts/:id')
  @RequirePermissions('accounting:write')
  updateAccount(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateAccountDto,
  ) {
    return this.service.updateAccount(user.clinicId, user.id, id, dto);
  }

  @Get('cost-centers')
  @RequirePermissions('accounting:read')
  getCostCenters(@CurrentUser() user: AuthUser) {
    return this.service.getCostCenters(user.clinicId);
  }

  @Post('cost-centers')
  @RequirePermissions('accounting:write')
  createCostCenter(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCostCenterDto,
  ) {
    return this.service.createCostCenter(user.clinicId, user.id, dto);
  }

  @Get('mappings')
  @RequirePermissions('accounting:read')
  getMappings(@CurrentUser() user: AuthUser) {
    return this.service.getMappings(user.clinicId);
  }

  @Put('mappings')
  @RequirePermissions('accounting:write')
  updateMappings(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateMappingsDto,
  ) {
    return this.service.updateMappings(user.clinicId, user.id, dto);
  }

  @Put('mappings/:eventCode')
  @RequirePermissions('accounting:write')
  updateMapping(
    @CurrentUser() user: AuthUser,
    @Param('eventCode', new ParseEnumPipe(AccountingEventCode))
    eventCode: AccountingEventCode,
    @Body() dto: UpdateMappingDto,
  ) {
    return this.service.updateMapping(
      user.clinicId,
      user.id,
      eventCode,
      dto,
    );
  }

  @Get('fiscal-years')
  @RequirePermissions('accounting:read')
  getFiscalYears(@CurrentUser() user: AuthUser) {
    return this.service.getFiscalYears(user.clinicId);
  }

  @Post('fiscal-years')
  @RequirePermissions('accounting:close')
  createFiscalYear(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateFiscalYearDto,
  ) {
    return this.service.createFiscalYear(user.clinicId, user.id, dto);
  }

  @Post('periods/:id/close')
  @RequirePermissions('accounting:close')
  closePeriod(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: PeriodActionDto,
  ) {
    return this.service.closePeriod(user.clinicId, user.id, id, dto);
  }

  @Post('periods/:id/reopen')
  @RequirePermissions('accounting:close')
  @Roles('SUPER_ADMIN', 'ACCOUNTING')
  reopenPeriod(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: PeriodActionDto,
  ) {
    return this.service.reopenPeriod(user.clinicId, user.id, id, dto);
  }

  @Get('fiscal-years/:id/closing-preview')
  @RequirePermissions('accounting:read')
  closingPreview(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.getClosingPreview(user.clinicId, id);
  }

  @Post('fiscal-years/:id/close')
  @RequirePermissions('accounting:close')
  closeFiscalYear(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: PeriodActionDto,
  ) {
    return this.service.closeFiscalYear(user.clinicId, user.id, id, dto);
  }

  @Post('fiscal-years/:id/reopen')
  @RequirePermissions('accounting:close')
  @Roles(Role.SUPER_ADMIN, Role.ACCOUNTING)
  reopenFiscalYear(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: PeriodActionDto,
  ) {
    return this.service.reopenFiscalYear(user.clinicId, user.id, id, dto);
  }
}
