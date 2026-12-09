import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JournalEntriesService } from './journal-entries.service';
import { PdfService } from '../../shared/pdf/pdf.service';
import { sendPdf } from '../../shared/pdf/send-pdf';
import {
  CreateJournalEntryDto,
  JournalEntryQueryDto,
  ReverseJournalEntryDto,
  UpdateJournalEntryDto,
} from './dto/journal-entry.dto';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('accounting-journal')
@ApiBearerAuth()
@Controller('accounting/journal-entries')
export class JournalEntriesController {
  constructor(
    private service: JournalEntriesService,
    private pdf: PdfService,
  ) {}

  @Get()
  @RequirePermissions('accounting:read')
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() query: JournalEntryQueryDto,
  ) {
    return this.service.findAll(user.clinicId, query);
  }

  @Get(':id')
  @RequirePermissions('accounting:read')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user.clinicId, id);
  }

  @Get(':id/pdf')
  @RequirePermissions('accounting:read')
  async downloadPdf(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const buffer = await this.pdf.journalEntryPdf(user.clinicId, id);
    sendPdf(res, buffer, `comprobante-${id}.pdf`);
  }

  @Post()
  @RequirePermissions('accounting:write')
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateJournalEntryDto,
  ) {
    return this.service.create(user.clinicId, user.id, dto);
  }

  @Put(':id')
  @RequirePermissions('accounting:write')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateJournalEntryDto,
  ) {
    return this.service.update(user.clinicId, user.id, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('accounting:write')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.remove(user.clinicId, user.id, id);
  }

  @Post(':id/post')
  @RequirePermissions('accounting:write')
  post(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.post(user.clinicId, user.id, id);
  }

  @Post(':id/reverse')
  @RequirePermissions('accounting:write')
  reverse(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReverseJournalEntryDto,
  ) {
    return this.service.reverse(user.clinicId, user.id, id, dto);
  }
}
