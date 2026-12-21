import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function buildWorkbook(sheetName: string, rows: unknown[][]) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  for (const row of rows) sheet.addRow(row);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

describe('Catalog Excel Import E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken = '';
  let receptionToken = '';
  let clinicId = '';
  const suffix = `${Date.now()}`;
  const labName = `Examen importado E2E ${suffix}`;
  const secondLabName = `Examen importado B E2E ${suffix}`;
  const invalidLabName = `Examen inválido E2E ${suffix}`;
  const imagingName = `Ecografía importada E2E ${suffix}`;
  const secondImagingName = `Tomografía importada E2E ${suffix}`;
  let labExamId = '';
  let labServiceItemId = '';
  let secondLabExamId = '';
  let secondLabServiceItemId = '';
  let imagingStudyId = '';
  let imagingServiceItemId = '';
  let secondImagingStudyId = '';
  let secondImagingServiceItemId = '';

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);

    const login = async (email: string, password: string) => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password })
        .expect(201);
      return response.body.accessToken as string;
    };
    adminToken = await login('admin@unior.local', 'Admin123!');
    receptionToken = await login('recepcion@unior.local', 'Recep123!');
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@unior.local' },
      select: { clinicId: true },
    });
    clinicId = admin.clinicId;
  });

  afterAll(async () => {
    if (prisma) {
      const labIds = [labExamId, secondLabExamId].filter(Boolean);
      const labServiceIds = [labServiceItemId, secondLabServiceItemId].filter(
        Boolean,
      );
      const imagingIds = [imagingStudyId, secondImagingStudyId].filter(Boolean);
      const imagingServiceIds = [
        imagingServiceItemId,
        secondImagingServiceItemId,
      ].filter(Boolean);
      const allIds = [...labIds, ...labServiceIds, ...imagingIds, ...imagingServiceIds];
      if (allIds.length > 0) {
        await prisma.audit.deleteMany({ where: { entityId: { in: allIds } } });
      }
      if (labIds.length > 0) {
        await prisma.labExamType.deleteMany({ where: { id: { in: labIds } } });
      }
      if (labServiceIds.length > 0) {
        await prisma.serviceCatalogItem.deleteMany({
          where: { id: { in: labServiceIds } },
        });
      }
      if (imagingIds.length > 0) {
        await prisma.imagingStudyType.deleteMany({
          where: { id: { in: imagingIds } },
        });
      }
      if (imagingServiceIds.length > 0) {
        await prisma.serviceCatalogItem.deleteMany({
          where: { id: { in: imagingServiceIds } },
        });
      }
    }
    await app?.close();
  });

  it('descarga plantillas y bloquea importación a roles sin permiso de gestión', async () => {
    for (const path of [
      '/api/lab-orders/exam-types/import-template',
      '/api/imaging-orders/study-types/import-template',
    ]) {
      const response = await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(response.headers['content-type']).toContain(XLSX_MIME);
      expect(Number(response.headers['content-length'])).toBeGreaterThan(1000);
    }

    const workbook = await buildWorkbook('Exámenes', [
      ['Nombre', 'Precio (Bs)'],
      ['No permitido', 10],
    ]);
    await request(app.getHttpServer())
      .post('/api/lab-orders/exam-types/import')
      .set('Authorization', `Bearer ${receptionToken}`)
      .attach('file', workbook, {
        filename: 'laboratorio.xlsx',
        contentType: XLSX_MIME,
      })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/imaging-orders/study-types/import')
      .set('Authorization', `Bearer ${receptionToken}`)
      .attach('file', workbook, {
        filename: 'imagenologia.xlsx',
        contentType: XLSX_MIME,
      })
      .expect(403);
  });

  it('importa exámenes de laboratorio, ignora ejemplos, reporta filas con error y actualiza existentes', async () => {
    const workbook = await buildWorkbook('Exámenes', [
      [
        'Nombre',
        'Categoría',
        'Tipo de muestra',
        'Método',
        'Precio (Bs)',
        'Tiempo de entrega (horas)',
        'Requiere orden médica',
        'Código LOINC',
      ],
      [
        'EJEMPLO: Hemograma completo',
        'Hematología',
        'SANGRE_ENTERA',
        'Automatizado',
        80,
        4,
        'Sí',
        '',
      ],
      [
        labName,
        'Importados',
        'SUERO',
        'Manual',
        '123,45',
        5,
        'Sí',
        '2345-7',
      ],
      [secondLabName, 'Importados', '', '', 'Bs 80', '', '', ''],
      [invalidLabName, 'Importados', '', '', 'precio inválido', '', '', ''],
      [labName, 'Duplicado', '', '', '50', '', '', ''],
    ]);

    const response = await request(app.getHttpServer())
      .post('/api/lab-orders/exam-types/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', workbook, {
        filename: 'laboratorio.xlsx',
        contentType: XLSX_MIME,
      })
      .expect(201);

    expect(response.body.data.totalRows).toBe(4);
    expect(response.body.data.created).toBe(2);
    expect(response.body.data.updated).toBe(0);
    expect(response.body.data.failed).toBe(2);
    expect(response.body.data.errors).toHaveLength(2);

    const labExam = await prisma.labExamType.findFirstOrThrow({
      where: { clinicId, name: labName },
      include: { analytes: true, serviceCatalogItem: true },
    });
    labExamId = labExam.id;
    labServiceItemId = labExam.serviceCatalogItemId ?? '';
    expect(Number(labExam.price)).toBe(123.45);
    expect(labExam.requiresMedicalOrder).toBe(true);
    expect(labExam.loincCode).toBe('2345-7');
    expect(labExam.analytes).toHaveLength(1);
    expect(labExam.analytes[0].code).toBe('RES');
    expect(labExam.serviceCatalogItem?.area).toBe('LABORATORY');

    const second = await prisma.labExamType.findFirstOrThrow({
      where: { clinicId, name: secondLabName },
      include: { serviceCatalogItem: true },
    });
    secondLabExamId = second.id;
    secondLabServiceItemId = second.serviceCatalogItemId ?? '';
    expect(Number(second.price)).toBe(80);

    const updateWorkbook = await buildWorkbook('Exámenes', [
      ['Nombre', 'Categoría', 'Precio (Bs)', 'Requiere orden médica'],
      [labName, 'Importados actualizado', '150', 'No'],
    ]);
    const updated = await request(app.getHttpServer())
      .post('/api/lab-orders/exam-types/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', updateWorkbook, {
        filename: 'laboratorio-actualizacion.xlsx',
        contentType: XLSX_MIME,
      })
      .expect(201);
    expect(updated.body.data.created).toBe(0);
    expect(updated.body.data.updated).toBe(1);
    expect(updated.body.data.failed).toBe(0);

    const labUpdated = await prisma.labExamType.findUniqueOrThrow({
      where: { id: labExamId },
      include: { analytes: true, serviceCatalogItem: true },
    });
    expect(Number(labUpdated.price)).toBe(150);
    expect(labUpdated.category).toBe('Importados actualizado');
    expect(labUpdated.requiresMedicalOrder).toBe(false);
    expect(labUpdated.analytes).toHaveLength(1);
    expect(Number(labUpdated.serviceCatalogItem?.price)).toBe(150);
  });

  it('importa estudios de imagenología, infiere modalidad y actualiza existentes', async () => {
    const workbook = await buildWorkbook('Estudios', [
      [
        'Nombre',
        'Modalidad',
        'Categoría',
        'Región / parte del cuerpo',
        'Precio (Bs)',
        'Duración (min)',
        'Tiempo de entrega (horas)',
        'Requiere orden médica',
        'Requiere contraste',
        'Control de embarazo',
        'Preparación',
        'Descripción',
      ],
      [
        'EJEMPLO: Ecografía abdominal',
        'Ecografía',
        'Ecografía',
        'Abdomen',
        180,
        20,
        1,
        'No',
        'No',
        'No',
        'Ayuno.',
        'Ejemplo.',
      ],
      [
        imagingName,
        'Ecografía',
        'Ecografía',
        'Abdomen',
        210,
        20,
        2,
        'No',
        'No',
        'No',
        'Ayuno de 6 a 8 horas.',
        'Estudio importado de prueba.',
      ],
      [
        secondImagingName,
        '',
        'Tomografía',
        'Tórax',
        '1.234,56',
        15,
        4,
        'Sí',
        'Sí',
        'Sí',
        'Retirar objetos metálicos.',
        'Tomografía importada de prueba.',
      ],
      [
        `Estudio inválido E2E ${suffix}`,
        'Modalidad inexistente',
        'Otros',
        '',
        100,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
      ],
    ]);

    const response = await request(app.getHttpServer())
      .post('/api/imaging-orders/study-types/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', workbook, {
        filename: 'imagenologia.xlsx',
        contentType: XLSX_MIME,
      })
      .expect(201);

    expect(response.body.data.totalRows).toBe(3);
    expect(response.body.data.created).toBe(2);
    expect(response.body.data.updated).toBe(0);
    expect(response.body.data.failed).toBe(1);

    const study = await prisma.imagingStudyType.findFirstOrThrow({
      where: { clinicId, name: imagingName },
      include: { serviceCatalogItem: true },
    });
    imagingStudyId = study.id;
    imagingServiceItemId = study.serviceCatalogItemId ?? '';
    expect(study.modality).toBe('ULTRASOUND');
    expect(Number(study.price)).toBe(210);
    expect(study.durationMinutes).toBe(20);
    expect(study.requiresMedicalOrder).toBe(false);
    expect(study.preparationInstructions).toBe('Ayuno de 6 a 8 horas.');
    expect(study.serviceCatalogItem?.area).toBe('IMAGING');

    const tomography = await prisma.imagingStudyType.findFirstOrThrow({
      where: { clinicId, name: secondImagingName },
      include: { serviceCatalogItem: true },
    });
    secondImagingStudyId = tomography.id;
    secondImagingServiceItemId = tomography.serviceCatalogItemId ?? '';
    expect(tomography.modality).toBe('CT');
    expect(Number(tomography.price)).toBe(1234.56);
    expect(tomography.requiresContrast).toBe(true);
    expect(tomography.requiresPregnancyCheck).toBe(true);

    const updateWorkbook = await buildWorkbook('Estudios', [
      ['Nombre', 'Precio (Bs)', 'Duración (min)'],
      [imagingName, '250', '25'],
    ]);
    const updated = await request(app.getHttpServer())
      .post('/api/imaging-orders/study-types/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', updateWorkbook, {
        filename: 'imagenologia-actualizacion.xlsx',
        contentType: XLSX_MIME,
      })
      .expect(201);
    expect(updated.body.data.created).toBe(0);
    expect(updated.body.data.updated).toBe(1);
    expect(updated.body.data.failed).toBe(0);

    const studyUpdated = await prisma.imagingStudyType.findUniqueOrThrow({
      where: { id: imagingStudyId },
      include: { serviceCatalogItem: true },
    });
    expect(Number(studyUpdated.price)).toBe(250);
    expect(studyUpdated.durationMinutes).toBe(25);
    expect(studyUpdated.modality).toBe('ULTRASOUND');
    expect(studyUpdated.requiresMedicalOrder).toBe(false);
    expect(Number(studyUpdated.serviceCatalogItem?.price)).toBe(250);
  });
});
