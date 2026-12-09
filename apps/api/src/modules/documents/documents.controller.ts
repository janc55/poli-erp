import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { DocumentsService } from './documents.service';
import {
  RegisterDocumentDto,
  UploadDocumentDto,
} from './dto/document.dto';
import { CurrentUser, AuthUser } from '../../shared/decorators/current-user.decorator';
import { RequirePermissions } from '../../shared/decorators/auth.decorators';

@ApiTags('documents')
@ApiBearerAuth()
@Controller('documents')
export class DocumentsController {
  constructor(private service: DocumentsService) {}

  @Get('patient/:patientId')
  @RequirePermissions('patients:read')
  listByPatient(
    @CurrentUser() user: AuthUser,
    @Param('patientId') patientId: string,
  ) {
    return this.service.listByPatient(user.clinicId, patientId);
  }

  @Post()
  @RequirePermissions('patients:write')
  register(@CurrentUser() user: AuthUser, @Body() dto: RegisterDocumentDto) {
    return this.service.register(user.clinicId, user.id, dto);
  }

  @Post('upload')
  @RequirePermissions('patients:write')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    @Body() dto: UploadDocumentDto,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.service.upload(user.clinicId, user.id, dto, file);
  }

  @Get(':id/download')
  @RequirePermissions('patients:read')
  async download(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { doc, buffer } = await this.service.download(user.clinicId, id);
    const encoded = encodeURIComponent(doc.fileName);
    res.set({
      'Content-Type': doc.mimeType ?? 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${encoded}"; filename*=UTF-8''${encoded}`,
      'Content-Length': String(buffer.length),
      'Cache-Control': 'no-store',
    });
    res.send(buffer);
  }

  @Delete(':id')
  @RequirePermissions('patients:write')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.remove(user.clinicId, user.id, id);
  }
}
