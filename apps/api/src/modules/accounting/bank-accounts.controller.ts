import {
  Body,
  Controller,
  Get,
  Param,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BankAccountsService } from './bank-accounts.service';
import {
  CreateBankAccountDto,
  ReconcileBankAccountDto,
} from './dto/receivables.dto';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('accounting-banks')
@ApiBearerAuth()
@Controller('accounting/bank-accounts')
export class BankAccountsController {
  constructor(private service: BankAccountsService) {}

  @Get()
  @RequirePermissions('accounting:read')
  findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user.clinicId);
  }

  @Post()
  @RequirePermissions('accounting:write')
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateBankAccountDto,
  ) {
    return this.service.create(user.clinicId, user.id, dto);
  }

  @Get(':id/reconciliations')
  @RequirePermissions('accounting:read')
  reconciliations(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.reconciliations(user.clinicId, id);
  }

  @Post(':id/reconcile')
  @RequirePermissions('accounting:write')
  reconcile(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReconcileBankAccountDto,
  ) {
    return this.service.reconcile(user.clinicId, user.id, id, dto);
  }
}
