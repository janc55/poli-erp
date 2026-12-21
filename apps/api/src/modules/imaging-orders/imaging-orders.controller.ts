import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ImagingOrdersService } from './imaging-orders.service';
import {
  AcquireImagingItemDto,
  CancelImagingOrderDto,
  CorrectImagingReportDto,
  CreateImagingOrderDto,
  CreateImagingStudyTypeDto,
  DeliverImagingOrderDto,
  ImagingOrderQueryDto,
  SaveImagingReportDto,
  UpdateImagingStudyTypeDto,
  ValidateImagingOrderDto,
} from './dto/imaging-order.dto';
import { PdfService } from '../../shared/pdf/pdf.service';
import { sendPdf } from '../../shared/pdf/send-pdf';
import { sendExcelFile } from '../../shared/excel/excel-import';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('imaging-orders')
@ApiBearerAuth()
@Controller('imaging-orders')
export class ImagingOrdersController {
  constructor(
    private service: ImagingOrdersService,
    private pdf: PdfService,
  ) {}

  @Get()
  @RequirePermissions('imaging:read')
  list(@CurrentUser() user: AuthUser, @Query() query: ImagingOrderQueryDto) {
    return this.service.list(user.clinicId, query, user);
  }

  @Get('pending')
  @RequirePermissions('imaging:read')
  pending(@CurrentUser() user: AuthUser) {
    return this.service.pending(user.clinicId, user);
  }

  @Get('study-types')
  @RequirePermissions('imaging:read')
  studyTypes(
    @CurrentUser() user: AuthUser,
    @Query('includeInactive') includeInactive?: string,
  ) {
    const canSeeInactive = ['SUPER_ADMIN', 'ADMIN'].includes(user.role);
    return this.service.studyTypes(
      user.clinicId,
      includeInactive === 'true' && canSeeInactive,
    );
  }

  @Get('study-types/import-template')
  @RequirePermissions('imaging:manage')
  async importTemplate(
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ): Promise<void> {
    void user;
    const buffer = await this.service.imagingStudyImportTemplate();
    sendExcelFile(res, buffer, 'plantilla-estudios-imagenologia.xlsx');
  }

  @Get(':id')
  @RequirePermissions('imaging:read')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user.clinicId, id, user);
  }

  @Get(':id/pdf')
  @RequirePermissions('imaging:read')
  async downloadPdf(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const buffer = await this.pdf.imagingOrderPdf(user.clinicId, id);
    sendPdf(res, buffer, `imagenologia-${id}.pdf`);
  }

  @Post()
  @RequirePermissions('imaging:request')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateImagingOrderDto) {
    return this.service.create(user.clinicId, user.id, dto, user);
  }

  @Post(':id/items/:itemId/acquire')
  @RequirePermissions('imaging:perform')
  acquireItem(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: AcquireImagingItemDto,
  ) {
    return this.service.acquireItem(
      user.clinicId,
      user.id,
      id,
      itemId,
      dto,
      user,
    );
  }

  @Put(':id/items/:itemId/report')
  @RequirePermissions('imaging:report')
  saveReport(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: SaveImagingReportDto,
  ) {
    return this.service.saveReport(
      user.clinicId,
      user.id,
      id,
      itemId,
      dto,
      user,
    );
  }

  @Post(':id/validate')
  @RequirePermissions('imaging:validate')
  validate(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ValidateImagingOrderDto,
  ) {
    return this.service.validate(user.clinicId, user.id, id, dto, user);
  }

  @Post(':id/items/:itemId/correct')
  @RequirePermissions('imaging:validate')
  correctItemReport(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: CorrectImagingReportDto,
  ) {
    return this.service.correctItemReport(
      user.clinicId,
      user.id,
      id,
      itemId,
      dto,
      user,
    );
  }

  @Post(':id/cancel')
  @RequirePermissions('imaging:cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CancelImagingOrderDto,
  ) {
    return this.service.cancel(user.clinicId, user.id, id, dto, user);
  }

  @Post(':id/deliver')
  @RequirePermissions('imaging:deliver')
  deliver(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: DeliverImagingOrderDto,
  ) {
    return this.service.deliver(user.clinicId, user.id, id, dto, user);
  }

  @Post(':id/items/:itemId/attachments')
  @RequirePermissions('imaging:report')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  uploadAttachment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.service.uploadAttachment(
      user.clinicId,
      user.id,
      id,
      itemId,
      file,
      user,
    );
  }

  @Get(':id/attachments/:attachmentId/download')
  @RequirePermissions('imaging:read')
  async downloadAttachment(
    @CurrentUser() user: AuthUser,
    @Param('attachmentId') attachmentId: string,
    @Res() res: Response,
  ): Promise<void> {
    const { attachment, buffer } = await this.service.downloadAttachment(
      user.clinicId,
      attachmentId,
    );
    const encoded = encodeURIComponent(attachment.fileName);
    res.set({
      'Content-Type': attachment.mimeType ?? 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${encoded}"; filename*=UTF-8''${encoded}`,
      'Content-Length': String(buffer.length),
      'Cache-Control': 'no-store',
    });
    res.send(buffer);
  }

  @Delete(':id/attachments/:attachmentId')
  @RequirePermissions('imaging:report')
  deleteAttachment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
  ) {
    return this.service.deleteAttachment(
      user.clinicId,
      user.id,
      id,
      attachmentId,
      user,
    );
  }

  @Post('study-types/import')
  @RequirePermissions('imaging:manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  importStudyTypes(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.service.importStudyTypes(user.clinicId, user.id, file);
  }

  @Post('study-types')
  @RequirePermissions('imaging:manage')
  createStudyType(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateImagingStudyTypeDto,
  ) {
    return this.service.createStudyType(user.clinicId, user.id, dto);
  }

  @Put('study-types/:id')
  @RequirePermissions('imaging:manage')
  updateStudyType(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateImagingStudyTypeDto,
  ) {
    return this.service.updateStudyType(user.clinicId, user.id, id, dto);
  }

  @Patch('study-types/:id/deactivate')
  @RequirePermissions('imaging:manage')
  deactivateStudyType(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.setStudyTypeActive(user.clinicId, user.id, id, false);
  }

  @Patch('study-types/:id/activate')
  @RequirePermissions('imaging:manage')
  activateStudyType(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.setStudyTypeActive(user.clinicId, user.id, id, true);
  }
}
