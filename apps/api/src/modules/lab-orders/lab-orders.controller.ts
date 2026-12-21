import {
  Body,
  Controller,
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
import { LabOrdersService } from './lab-orders.service';
import {
  CancelLabOrderDto,
  CollectLabOrderDto,
  CorrectLabItemResultsDto,
  CreateLabExamTypeDto,
  CreateLabOrderDto,
  DeliverLabOrderDto,
  LabOrderQueryDto,
  RecordLabResultsDto,
  UpdateLabExamTypeDto,
  ValidateLabOrderDto,
} from './dto/lab-order.dto';
import { PdfService } from '../../shared/pdf/pdf.service';
import { sendPdf } from '../../shared/pdf/send-pdf';
import { sendExcelFile } from '../../shared/excel/excel-import';
import {
  CurrentUser,
  AuthUser,
} from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('lab-orders')
@ApiBearerAuth()
@Controller('lab-orders')
export class LabOrdersController {
  constructor(
    private service: LabOrdersService,
    private pdf: PdfService,
  ) {}

  @Get()
  @RequirePermissions('laboratory:read')
  list(@CurrentUser() user: AuthUser, @Query() query: LabOrderQueryDto) {
    return this.service.list(user.clinicId, query, user);
  }

  @Get('pending')
  @RequirePermissions('laboratory:read')
  pending(@CurrentUser() user: AuthUser) {
    return this.service.pending(user.clinicId, user);
  }

  @Get('exam-types')
  @RequirePermissions('laboratory:read')
  examTypes(
    @CurrentUser() user: AuthUser,
    @Query('includeInactive') includeInactive?: string,
  ) {
    const canSeeInactive = ['SUPER_ADMIN', 'ADMIN'].includes(user.role);
    return this.service.examTypes(
      user.clinicId,
      includeInactive === 'true' && canSeeInactive,
    );
  }

  @Get('exam-types/import-template')
  @RequirePermissions('laboratory:manage')
  async importTemplate(
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ): Promise<void> {
    void user;
    const buffer = await this.service.labExamImportTemplate();
    sendExcelFile(res, buffer, 'plantilla-examenes-laboratorio.xlsx');
  }

  @Get(':id')
  @RequirePermissions('laboratory:read')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.findOne(user.clinicId, id, user);
  }

  @Get(':id/pdf')
  @RequirePermissions('laboratory:read')
  async downloadPdf(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const buffer = await this.pdf.labOrderPdf(user.clinicId, id);
    sendPdf(res, buffer, `laboratorio-${id}.pdf`);
  }

  @Post()
  @RequirePermissions('laboratory:request')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLabOrderDto) {
    return this.service.create(user.clinicId, user.id, dto, user);
  }

  @Post(':id/collect')
  @RequirePermissions('laboratory:collect')
  collect(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CollectLabOrderDto,
  ) {
    return this.service.collect(user.clinicId, user.id, id, dto, user);
  }

  @Post(':id/results')
  @RequirePermissions('laboratory:process')
  recordResults(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: RecordLabResultsDto,
  ) {
    return this.service.recordResults(user.clinicId, user.id, id, dto, user);
  }

  @Post(':id/validate')
  @RequirePermissions('laboratory:validate')
  validate(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ValidateLabOrderDto,
  ) {
    return this.service.validate(user.clinicId, user.id, id, dto, user);
  }

  @Post(':id/items/:itemId/correct')
  @RequirePermissions('laboratory:validate')
  correctItemResults(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: CorrectLabItemResultsDto,
  ) {
    return this.service.correctItemResults(
      user.clinicId,
      user.id,
      id,
      itemId,
      dto,
      user,
    );
  }

  @Post(':id/cancel')
  @RequirePermissions('laboratory:cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CancelLabOrderDto,
  ) {
    return this.service.cancel(user.clinicId, user.id, id, dto, user);
  }

  @Post(':id/deliver')
  @RequirePermissions('laboratory:deliver')
  deliver(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: DeliverLabOrderDto,
  ) {
    return this.service.deliver(user.clinicId, user.id, id, dto, user);
  }

  @Post('exam-types/import')
  @RequirePermissions('laboratory:manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  importExamTypes(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.service.importExamTypes(user.clinicId, user.id, file);
  }

  @Post('exam-types')
  @RequirePermissions('laboratory:manage')
  createExamType(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateLabExamTypeDto,
  ) {
    return this.service.createExamType(user.clinicId, user.id, dto);
  }

  @Put('exam-types/:id')
  @RequirePermissions('laboratory:manage')
  updateExamType(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateLabExamTypeDto,
  ) {
    return this.service.updateExamType(user.clinicId, user.id, id, dto);
  }

  @Patch('exam-types/:id/deactivate')
  @RequirePermissions('laboratory:manage')
  deactivateExamType(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.setExamTypeActive(user.clinicId, user.id, id, false);
  }

  @Patch('exam-types/:id/activate')
  @RequirePermissions('laboratory:manage')
  activateExamType(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.setExamTypeActive(user.clinicId, user.id, id, true);
  }
}
