import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentsService } from './documents.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { StorageService } from '../../shared/storage/storage.service';

const mockPrisma = {
  patient: {
    findFirst: jest.fn(),
  },
  document: {
    findMany: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
  },
};

const mockAudit = {
  log: jest.fn().mockResolvedValue(undefined),
};

const mockConfig = {
  get: jest.fn((key: string, fallback?: unknown) =>
    key === 'UPLOAD_MAX_MB' ? 10 : fallback,
  ),
};

const mockStorage = {
  buildKey: jest.fn(() => 'clinic-1/patient-1/file-uuid.pdf'),
  save: jest.fn().mockResolvedValue(undefined),
  read: jest.fn(),
  delete: jest.fn().mockResolvedValue(undefined),
  extensionFor: jest.fn(() => '.pdf'),
};

const file = (overrides: Partial<Express.Multer.File> = {}) =>
  ({
    fieldname: 'file',
    originalname: 'informe médico.pdf',
    mimetype: 'application/pdf',
    size: 1024,
    buffer: Buffer.from('%PDF-test'),
    ...overrides,
  }) as Express.Multer.File;

describe('DocumentsService', () => {
  let service: DocumentsService;

  beforeEach(() => {
    service = new DocumentsService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
      mockConfig as unknown as ConfigService,
      mockStorage as unknown as StorageService,
    );
    jest.clearAllMocks();
    mockPrisma.document.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'doc-1',
        ...data,
      }),
    );
  });

  it('valida que el paciente pertenezca a la clínica al listar', async () => {
    mockPrisma.patient.findFirst.mockResolvedValueOnce({ id: 'p-1' });

    await service.listByPatient('clinic-1', 'p-1');

    expect(mockPrisma.patient.findFirst).toHaveBeenCalledWith({
      where: { id: 'p-1', clinicId: 'clinic-1' },
      select: { id: true },
    });
    expect(mockPrisma.document.findMany).toHaveBeenCalledWith({
      where: { patientId: 'p-1' },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('devuelve 404 si el paciente es de otra clínica', async () => {
    mockPrisma.patient.findFirst.mockResolvedValueOnce(null);

    await expect(service.listByPatient('clinic-2', 'p-1')).rejects.toThrow(
      NotFoundException,
    );
    expect(mockPrisma.document.findMany).not.toHaveBeenCalled();
  });

  it('sube un PDF permitido y persiste metadatos', async () => {
    mockPrisma.patient.findFirst.mockResolvedValueOnce({ id: 'p-1' });

    const result = await service.upload(
      'clinic-1',
      'user-1',
      { patientId: 'p-1', type: 'LAB_RESULT' as never },
      file(),
    );

    expect(mockStorage.save).toHaveBeenCalledWith(
      'clinic-1/patient-1/file-uuid.pdf',
      Buffer.from('%PDF-test'),
    );
    const data = mockPrisma.document.create.mock.calls[0][0].data;
    expect(data.patientId).toBe('p-1');
    expect(data.fileUrl).toBe('clinic-1/patient-1/file-uuid.pdf');
    expect(data.mimeType).toBe('application/pdf');
    expect(data.fileName).toBe('informe médico.pdf');
    expect(result.success).toBe(true);
    expect(mockAudit.log).toHaveBeenCalled();
  });

  it('rechaza MIME no permitido sin guardar archivo', async () => {
    mockPrisma.patient.findFirst.mockResolvedValueOnce({ id: 'p-1' });

    await expect(
      service.upload(
        'clinic-1',
        'user-1',
        { patientId: 'p-1', type: 'OTHER' as never },
        file({ mimetype: 'text/plain', originalname: 'nota.txt' }),
      ),
    ).rejects.toThrow(BadRequestException);
    expect(mockStorage.save).not.toHaveBeenCalled();
  });

  it('rechaza archivos que superan el máximo configurado', async () => {
    mockPrisma.patient.findFirst.mockResolvedValueOnce({ id: 'p-1' });

    await expect(
      service.upload(
        'clinic-1',
        'user-1',
        { patientId: 'p-1', type: 'OTHER' as never },
        file({ size: 11 * 1024 * 1024 }),
      ),
    ).rejects.toThrow('tamaño máximo');
    expect(mockStorage.save).not.toHaveBeenCalled();
  });

  it('descarga un archivo de la propia clínica', async () => {
    mockPrisma.document.findFirst.mockResolvedValueOnce({
      id: 'doc-1',
      fileUrl: 'clinic-1/patient-1/file-uuid.pdf',
      fileName: 'informe.pdf',
      mimeType: 'application/pdf',
    });
    mockStorage.read.mockResolvedValueOnce(Buffer.from('%PDF-test'));

    const result = await service.download('clinic-1', 'doc-1');

    expect(result.buffer.toString()).toBe('%PDF-test');
    expect(mockPrisma.document.findFirst).toHaveBeenCalledWith({
      where: { id: 'doc-1', patient: { clinicId: 'clinic-1' } },
    });
  });

  it('devuelve 404 al descargar un documento de otra clínica', async () => {
    mockPrisma.document.findFirst.mockResolvedValueOnce(null);

    await expect(service.download('clinic-2', 'doc-1')).rejects.toThrow(
      NotFoundException,
    );
    expect(mockStorage.read).not.toHaveBeenCalled();
  });

  it('devuelve 404 al borrar un documento de otra clínica', async () => {
    mockPrisma.document.findFirst.mockResolvedValueOnce(null);

    await expect(service.remove('clinic-2', 'user-1', 'doc-1')).rejects.toThrow(
      NotFoundException,
    );
    expect(mockPrisma.document.delete).not.toHaveBeenCalled();
  });

  it('elimina el archivo del almacenamiento al borrar el documento', async () => {
    mockPrisma.document.findFirst.mockResolvedValueOnce({
      id: 'doc-1',
      fileUrl: 'clinic-1/patient-1/file-uuid.pdf',
    });

    await service.remove('clinic-1', 'user-1', 'doc-1');

    expect(mockPrisma.document.delete).toHaveBeenCalledWith({
      where: { id: 'doc-1' },
    });
    expect(mockStorage.delete).toHaveBeenCalledWith(
      'clinic-1/patient-1/file-uuid.pdf',
    );
    expect(mockAudit.log).toHaveBeenCalled();
  });
});
