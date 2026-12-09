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
import { CashVouchersService } from './cash-vouchers.service';
import {
  CreateCashVoucherDto,
  VoidCashVoucherDto,
} from './dto/cash-voucher.dto';
import { PdfService } from '../../shared/pdf/pdf.service';
import { sendPdf } from '../../shared/pdf/send-pdf';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('cash-vouchers')
@ApiBearerAuth()
@Controller('cash-sessions')
export class CashVouchersController {
  constructor(
    private service: CashVouchersService,
    private pdf: PdfService,
  ) {}

  @Get(':id/vouchers')
  @RequirePermissions('cash-sessions:read')
  list(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.list(user.clinicId, id);
  }

  @Post(':id/vouchers')
  @RequirePermissions('cash-sessions:write')
  create(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreateCashVoucherDto,
  ) {
    return this.service.create(user.clinicId, user.id, id, dto);
  }

  @Post('vouchers/:voucherId/void')
  @RequirePermissions('cash-sessions:write')
  voidVoucher(
    @CurrentUser() user: AuthUser,
    @Param('voucherId') voucherId: string,
    @Body() dto: VoidCashVoucherDto,
  ) {
    return this.service.voidVoucher(user.clinicId, user.id, voucherId, dto);
  }

  @Get('vouchers/:voucherId/pdf')
  @RequirePermissions('cash-sessions:read')
  async downloadPdf(
    @CurrentUser() user: AuthUser,
    @Param('voucherId') voucherId: string,
    @Res() res: Response,
  ): Promise<void> {
    const buffer = await this.pdf.cashVoucherPdf(user.clinicId, voucherId);
    sendPdf(res, buffer, `vale-caja-${voucherId}.pdf`);
  }
}
