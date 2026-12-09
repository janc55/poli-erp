import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { basename } from 'path';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { StorageService } from '../../shared/storage/storage.service';
import {
  RegisterDocumentDto,
  UploadDocumentDto,
} from './dto/document.dto';

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
];

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger('Documents');

  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private config: ConfigService,
    private storage: StorageService,
  ) {}

  async listByPatient(clinicId: string, patientId: string) {
    await this.assertPatient(clinicId, patientId);

    const data = await this.prisma.document.findMany({
      where: { patientId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  async register(clinicId: string, userId: string, dto: RegisterDocumentDto) {
    await this.assertPatient(clinicId, dto.patientId);

    const doc = await this.prisma.document.create({
      data: {
        patientId: dto.patientId,
        fileName: dto.fileName,
        fileUrl: dto.fileUrl,
        type: dto.type,
        mimeType: dto.mimeType,
        sizeBytes: dto.sizeBytes,
      },
    });
    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'Document',
      entityId: doc.id,
      newData: doc,
    });
    return { success: true, data: doc };
  }

  async upload(
    clinicId: string,
    userId: string,
    dto: UploadDocumentDto,
    file: Express.Multer.File | undefined,
  ) {
    if (!file) {
      throw new BadRequestException('Debe adjuntar un archivo en el campo "file"');
    }
    await this.assertPatient(clinicId, dto.patientId);

    const maxMb = Number(this.config.get('UPLOAD_MAX_MB', 10));
    const maxBytes = maxMb * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new BadRequestException(
        `El archivo supera el tamaño máximo de ${maxMb} MB`,
      );
    }
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      throw new BadRequestException(
        'Formato no permitido. Use PDF, JPEG, PNG o WebP',
      );
    }

    const extension = this.storage.extensionFor(file.mimetype, file.originalname);
    const safeBase = basename(file.originalname, extension)
      .replace(/[^\w.\- ()áéíóúÁÉÍÓÚñÑ]+/g, '_')
      .trim()
      .slice(0, 100) || 'documento';
    const fileName = `${safeBase}${extension}`;
    const key = this.storage.buildKey(clinicId, dto.patientId, file.mimetype);

    await this.storage.save(key, file.buffer);

    let doc;
    try {
      doc = await this.prisma.document.create({
        data: {
          patientId: dto.patientId,
          fileName,
          fileUrl: key,
          type: dto.type,
          mimeType: file.mimetype,
          sizeBytes: file.size,
        },
      });
    } catch (error) {
      await this.storage.delete(key).catch(() => undefined);
      throw error;
    }

    await this.audit.log({
      userId,
      action: 'CREATE',
      entity: 'Document',
      entityId: doc.id,
      newData: doc,
    });

    return { success: true, data: doc };
  }

  async download(clinicId: string, id: string) {
    const doc = await this.prisma.document.findFirst({
      where: { id, patient: { clinicId } },
    });
    if (!doc) throw new NotFoundException('Documento no encontrado');

    try {
      const buffer = await this.storage.read(doc.fileUrl);
      return { doc, buffer };
    } catch {
      throw new NotFoundException('Archivo no encontrado en el almacenamiento');
    }
  }

  async remove(clinicId: string, userId: string, id: string) {
    const doc = await this.prisma.document.findFirst({
      where: { id, patient: { clinicId } },
    });
    if (!doc) throw new NotFoundException('Documento no encontrado');

    await this.prisma.document.delete({ where: { id } });
    await this.storage.delete(doc.fileUrl).catch((error) => {
      this.logger.warn(
        `No se pudo borrar el archivo ${doc.fileUrl}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    });
    await this.audit.log({
      userId,
      action: 'DELETE',
      entity: 'Document',
      entityId: id,
      oldData: doc,
    });
    return { success: true, message: 'Documento eliminado' };
  }

  private async assertPatient(clinicId: string, patientId: string) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, clinicId },
      select: { id: true },
    });
    if (!patient) throw new NotFoundException('Paciente no encontrado');
  }
}
