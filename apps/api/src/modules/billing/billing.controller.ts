import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@poli-erp/database';
import { BillingService } from './billing.service';
import {
  CancelBillingDto,
  CreateBillingDto,
  RegisterPaymentDto,
  UpdateBillingDto,
} from './dto/billing.dto';
import { PaginationQueryDto } from '../../shared/dto/pagination.dto';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions, Roles } from '../../shared/decorators/auth.decorators';

@ApiTags('billing')
@ApiBearerAuth()
@Controller('billing')
@Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.RECEPTION, Role.ACCOUNTING)
export class BillingController {
  constructor(
    private service: BillingService,
    private config: ConfigService,
  ) {}

  @Get()
  @RequirePermissions('billing:read')
  findAll(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.service.findAll(user.clinicId, query);
  }

  @Get('invoice/:number')
  @RequirePermissions('billing:read')
  byInvoiceNumber(@CurrentUser() user: AuthUser, @Param('number') number: string) {
    return this.service.findByInvoiceNumber(user.clinicId, number);
  }

  @Get(':id')
  @RequirePermissions('billing:read')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user.clinicId, id);
  }

  @Post()
  @RequirePermissions('billing:write')
  @ApiOperation({
    summary: 'LEGACY/internal: facturación histórica (no fiscal SIN)',
    description:
      'Se mantiene para compatibilidad hasta SDD-02. La UI operativa migrará a órdenes de servicio y recibos. Controlado por ENABLE_FISCAL_INVOICING y ENABLE_LEGACY_BILLING_WRITES.',
    deprecated: true,
  })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBillingDto) {
    this.assertLegacyWritesEnabled();
    return this.service.create(user.clinicId, user.id, dto);
  }

  @Put(':id')
  @RequirePermissions('billing:write')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateBillingDto,
  ) {
    this.assertLegacyWritesEnabled();
    return this.service.update(user.clinicId, id, dto);
  }

  @Post(':id/pay')
  @RequirePermissions('billing:write')
  pay(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: RegisterPaymentDto,
  ) {
    this.assertLegacyWritesEnabled();
    return this.service.registerPayment(user.clinicId, user.id, id, dto);
  }

  @Post(':id/cancel')
  @RequirePermissions('billing:write')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CancelBillingDto,
  ) {
    this.assertLegacyWritesEnabled();
    return this.service.cancel(user.clinicId, user.id, id, dto.reason);
  }

  private assertLegacyWritesEnabled() {
    const enabled =
      this.config.get<string>('ENABLE_LEGACY_BILLING_WRITES', 'false') ===
      'true';
    if (!enabled) {
      throw new ForbiddenException(
        'La facturación legacy está deshabilitada. Use órdenes de servicio y recibos.',
      );
    }
  }
}
