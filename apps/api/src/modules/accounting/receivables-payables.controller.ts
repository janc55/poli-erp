import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  PayablesService,
  ReceivablesService,
} from './receivables-payables.service';
import {
  CreatePayableDto,
  CreateReceivableDto,
  PayableQueryDto,
  PayPayableDto,
  PayReceivableDto,
  ReceivableQueryDto,
} from './dto/receivables.dto';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('accounting-receivables')
@ApiBearerAuth()
@Controller('accounting/receivables')
export class ReceivablesController {
  constructor(private service: ReceivablesService) {}

  @Get()
  @RequirePermissions('accounting:read')
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() query: ReceivableQueryDto,
  ) {
    return this.service.findAll(user.clinicId, query);
  }

  @Post()
  @RequirePermissions('accounting:write')
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateReceivableDto,
  ) {
    return this.service.create(user.clinicId, user.id, dto);
  }

  @Post(':id/pay')
  @RequirePermissions('accounting:write')
  pay(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: PayReceivableDto,
  ) {
    return this.service.pay(user.clinicId, user.id, id, dto);
  }
}

@ApiTags('accounting-payables')
@ApiBearerAuth()
@Controller('accounting/payables')
export class PayablesController {
  constructor(private service: PayablesService) {}

  @Get()
  @RequirePermissions('accounting:read')
  findAll(@CurrentUser() user: AuthUser, @Query() query: PayableQueryDto) {
    return this.service.findAll(user.clinicId, query);
  }

  @Post()
  @RequirePermissions('accounting:write')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePayableDto) {
    return this.service.create(user.clinicId, user.id, dto);
  }

  @Post(':id/pay')
  @RequirePermissions('accounting:write')
  pay(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: PayPayableDto,
  ) {
    return this.service.pay(user.clinicId, user.id, id, dto);
  }
}
