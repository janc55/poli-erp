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
import { ReceiptsService } from './receipts.service';
import {
  CreateReceiptDto,
  ReceiptQueryDto,
  VoidReceiptDto,
} from './dto/receipt.dto';
import { PdfService } from '../../shared/pdf/pdf.service';
import { sendPdf } from '../../shared/pdf/send-pdf';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions, Roles } from '../../shared/decorators/auth.decorators';

@ApiTags('receipts')
@ApiBearerAuth()
@Controller('receipts')
@Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.RECEPTION, Role.ACCOUNTING)
export class ReceiptsController {
  constructor(
    private service: ReceiptsService,
    private pdf: PdfService,
  ) {}

  @Get()
  @RequirePermissions('receipts:read')
  findAll(@CurrentUser() user: AuthUser, @Query() query: ReceiptQueryDto) {
    return this.service.findAll(user.clinicId, query);
  }

  @Get(':id')
  @RequirePermissions('receipts:read')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user.clinicId, id);
  }

  @Get(':id/pdf')
  @RequirePermissions('receipts:read')
  async downloadPdf(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('format') format: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const buffer = await this.pdf.receiptPdf(
      user.clinicId,
      id,
      format === 'ticket80'
        ? 'ticket80'
        : format === 'a4'
          ? 'a4'
          : 'halfLetter',
    );
    sendPdf(res, buffer, `recibo-${id}.pdf`);
  }

  @Post()
  @RequirePermissions('receipts:write')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateReceiptDto) {
    return this.service.create(user.clinicId, user.id, dto);
  }

  @Post(':id/void')
  @RequirePermissions('receipts:void')
  voidReceipt(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: VoidReceiptDto,
  ) {
    return this.service.voidReceipt(user.clinicId, user.id, id, dto);
  }
}
