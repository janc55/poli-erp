import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { Gender } from '@poli-erp/database';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

describe('Imaging E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken = '';
  let receptionToken = '';
  let imagingToken = '';
  let clinicId = '';
  let doctorId = '';
  let patientId = '';
  let medicalRecordId = '';
  let directStudyId = '';
  let restrictedStudyId = '';
  let restrictedServiceItemId = '';
  let supplyProductId = '';
  let directOrderId = '';
  let directServiceOrderId = '';
  let orderId = '';
  let serviceOrderId = '';
  let attachmentId = '';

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
    imagingToken = await login('imagenologia@unior.local', 'Imagen123!');

    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@unior.local' },
      select: { clinicId: true },
    });
    clinicId = admin.clinicId;
    const doctor = await prisma.user.findUniqueOrThrow({
      where: { email: 'doctor@unior.local' },
      select: { id: true },
    });
    doctorId = doctor.id;

    const patient = await prisma.patient.create({
      data: {
        clinicId,
        dni: `E2E-IMG-${Date.now()}`,
        firstName: 'Paciente',
        lastName: 'Imagenología E2E',
        birthDate: new Date('1990-01-01T00:00:00.000Z'),
        gender: Gender.MALE,
        phone: '70000001',
      },
      select: { id: true },
    });
    patientId = patient.id;

    const study = await prisma.imagingStudyType.findFirstOrThrow({
      where: {
        clinicId,
        code: 'EST-US001',
        isActive: true,
        requiresMedicalOrder: false,
      },
    });
    directStudyId = study.id;

    const record = await prisma.medicalRecord.create({
      data: {
        clinicId,
        patientId,
        doctorId,
        reason: 'Evaluación E2E de imagenología',
        visitDate: new Date(),
      },
      select: { id: true },
    });
    medicalRecordId = record.id;
  });

  afterAll(async () => {
    if (prisma) {
      const orderIds = [orderId, directOrderId].filter(Boolean);
      const serviceOrderIds = [serviceOrderId, directServiceOrderId].filter(Boolean);
      if (orderIds.length > 0) {
        await prisma.notificationMessage.deleteMany({
          where: { imagingOrderId: { in: orderIds } },
        });
      }
      if (serviceOrderIds.length > 0) {
        await prisma.audit.deleteMany({
          where: { entityId: { in: serviceOrderIds } },
        });
        await prisma.serviceOrder.deleteMany({
          where: { id: { in: serviceOrderIds } },
        });
      }
      const cleanupIds = [
        ...orderIds,
        restrictedStudyId,
        restrictedServiceItemId,
        supplyProductId,
        attachmentId,
      ].filter(Boolean);
      if (cleanupIds.length > 0) {
        await prisma.audit.deleteMany({
          where: { entityId: { in: cleanupIds } },
        });
      }
      if (orderIds.length > 0) {
        await prisma.imagingOrder.deleteMany({ where: { id: { in: orderIds } } });
      }
      if (restrictedStudyId) {
        await prisma.imagingStudyType.deleteMany({
          where: { id: restrictedStudyId },
        });
      }
      if (restrictedServiceItemId) {
        await prisma.serviceCatalogItem.deleteMany({
          where: { id: restrictedServiceItemId },
        });
      }
      if (supplyProductId) {
        const movementIds = (
          await prisma.inventoryMovement.findMany({
            where: { productId: supplyProductId },
            select: { id: true },
          })
        ).map((movement) => movement.id);
        if (movementIds.length > 0) {
          await prisma.journalEntry.deleteMany({
            where: {
              sourceType: 'INVENTORY_MOVEMENT',
              sourceId: { in: movementIds },
            },
          });
          await prisma.audit.deleteMany({
            where: { entityId: { in: movementIds } },
          });
          await prisma.inventoryMovement.deleteMany({
            where: { id: { in: movementIds } },
          });
        }
        await prisma.product.deleteMany({ where: { id: supplyProductId } });
      }
      if (medicalRecordId) {
        await prisma.medicalRecord.deleteMany({ where: { id: medicalRecordId } });
      }
      if (patientId) {
        await prisma.audit.deleteMany({ where: { entityId: patientId } });
        await prisma.patient.deleteMany({ where: { id: patientId } });
      }
    }
    await app?.close();
  });

  it('crea estudio con código automático y bloquea solicitud directa si requiere orden médica', async () => {
    const product = await request(app.getHttpServer())
      .post('/api/inventory/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Medio de contraste E2E ${Date.now()}`,
        category: 'MEDICAL_SUPPLY',
        unit: 'frasco',
        purchasePrice: 10,
        salePrice: 20,
        stock: 10,
        minStock: 1,
      })
      .expect(201);
    supplyProductId = product.body.data.id;

    const created = await request(app.getHttpServer())
      .post('/api/imaging-orders/study-types')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Tomografía de prueba E2E',
        modality: 'CT',
        category: 'Tomografía',
        bodyPart: 'Abdomen',
        preparationInstructions: 'Ayuno de 4 horas.',
        price: 500,
        durationMinutes: 20,
        turnaroundHours: 4,
        requiresMedicalOrder: true,
        requiresContrast: true,
        requiresPregnancyCheck: true,
        supplies: [{ productId: supplyProductId, quantity: 2 }],
      })
      .expect(201);

    restrictedStudyId = created.body.data.id;
    restrictedServiceItemId = created.body.data.serviceCatalogItemId;
    expect(created.body.data.code).toMatch(/^EST-[A-HJ-NP-Z2-9]{6}$/);
    expect(created.body.data.serviceCatalogItem.code).toMatch(
      /^IMG-[A-HJ-NP-Z2-9]{6}$/,
    );
    expect(created.body.data.serviceCatalogItem.area).toBe('IMAGING');

    const rejected = await request(app.getHttpServer())
      .post('/api/imaging-orders')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        source: 'DIRECT',
        patientId,
        items: [{ studyTypeId: restrictedStudyId }],
      });
    expect(rejected.status).toBe(400);
  });

  it('crea orden directa y bloquea realización sin adelanto', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/imaging-orders')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        source: 'DIRECT',
        patientId,
        priority: 'ROUTINE',
        items: [{ studyTypeId: directStudyId }],
      })
      .expect(201);

    directOrderId = created.body.data.id;
    directServiceOrderId = created.body.data.serviceOrder?.id;
    expect(created.body.data.orderNumber).toMatch(/^IMG-\d{4}-\d{6}$/);
    expect(created.body.data.status).toBe('REQUESTED');
    expect(created.body.data.serviceOrder?.status).toBe('PENDING_PAYMENT');

    const itemId = created.body.data.items[0].id as string;
    await request(app.getHttpServer())
      .post(`/api/imaging-orders/${directOrderId}/items/${itemId}/acquire`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .send({})
      .expect(409);
  });

  it('flujo interno: adelanto, checklist, realización, informe, validación, adjuntos, corrección y PDF', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/imaging-orders')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        source: 'INTERNAL',
        patientId,
        medicalRecordId,
        priority: 'URGENT',
        clinicalIndication: 'Dolor abdominal de estudio',
        items: [{ studyTypeId: restrictedStudyId }],
      })
      .expect(201);

    orderId = created.body.data.id;
    serviceOrderId = created.body.data.serviceOrder?.id;
    const itemId = created.body.data.items[0].id as string;
    expect(orderId).toBeTruthy();
    expect(created.body.data.status).toBe('REQUESTED');
    expect(created.body.data.serviceOrder?.status).toBe('PENDING_PAYMENT');

    await prisma.serviceOrder.update({
      where: { id: serviceOrderId },
      data: {
        status: 'PARTIALLY_PAID',
        paidAmount: 100,
        balance: 400,
      },
    });

    await request(app.getHttpServer())
      .post(`/api/imaging-orders/${orderId}/items/${itemId}/acquire`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .send({ notes: 'Sin checklist' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/imaging-orders/${orderId}/items/${itemId}/acquire`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .send({
        safetyChecklist: {
          pregnancyScreened: true,
          allergiesReviewed: true,
          consentSigned: false,
        },
      })
      .expect(400);

    const acquired = await request(app.getHttpServer())
      .post(`/api/imaging-orders/${orderId}/items/${itemId}/acquire`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .send({
        notes: 'Estudio realizado sin complicaciones',
        safetyChecklist: {
          pregnancyScreened: true,
          allergiesReviewed: true,
          consentSigned: true,
          contrastAdministered: true,
        },
      })
      .expect(201);
    expect(acquired.body.data.status).toBe('IN_PROGRESS');
    expect(acquired.body.data.items[0].status).toBe('ACQUIRED');

    const productAfter = await prisma.product.findUniqueOrThrow({
      where: { id: supplyProductId },
    });
    expect(productAfter.stock).toBe(8);
    const movements = await prisma.inventoryMovement.findMany({
      where: { productId: supplyProductId, type: 'OUT' },
    });
    expect(movements).toHaveLength(1);
    expect(movements[0].reference).toBe(
      `IMG:${acquired.body.data.orderNumber}`,
    );
    const opening = await prisma.inventoryMovement.findFirst({
      where: { productId: supplyProductId, type: 'OPENING' },
    });
    expect(opening?.quantity).toBe(10);

    await request(app.getHttpServer())
      .put(`/api/imaging-orders/${orderId}/items/${itemId}/report`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ technique: 'No permitido' })
      .expect(403);

    const upload = await request(app.getHttpServer())
      .post(`/api/imaging-orders/${orderId}/items/${itemId}/attachments`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .attach('file', Buffer.from('archivo de prueba'), {
        filename: 'estudio.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    const uploadedAttachment = upload.body.data.items[0].attachments[0];
    attachmentId = uploadedAttachment.id;
    expect(uploadedAttachment.fileName).toBe('estudio.pdf');

    await request(app.getHttpServer())
      .put(`/api/imaging-orders/${orderId}/items/${itemId}/report`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .send({ technique: 'Técnica realizada' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/imaging-orders/${orderId}/validate`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .send({})
      .expect(400);

    await request(app.getHttpServer())
      .put(`/api/imaging-orders/${orderId}/items/${itemId}/report`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .send({
        technique: 'Tomografía de abdomen con contraste endovenoso.',
        findings: 'Sin alteraciones agudas evidentes.',
        impression: 'Estudio sin hallazgos significativos.',
        recommendation: 'Correlación clínica.',
      })
      .expect(200);

    const validated = await request(app.getHttpServer())
      .post(`/api/imaging-orders/${orderId}/validate`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .send({})
      .expect(201);
    expect(validated.body.data.status).toBe('COMPLETED');
    expect(validated.body.data.items[0].status).toBe('VALIDATED');

    const notification = await prisma.notificationMessage.findFirst({
      where: {
        imagingOrderId: orderId,
        type: 'IMAGING_REPORT_READY',
      },
    });
    expect(notification).not.toBeNull();

    const corrected = await request(app.getHttpServer())
      .post(`/api/imaging-orders/${orderId}/items/${itemId}/correct`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .send({
        reason: 'Ampliación de hallazgo',
        technique: 'Tomografía de abdomen con contraste endovenoso.',
        findings: 'Hallazgo corregido y ampliado.',
        impression: 'Estudio sin hallazgos significativos.',
      })
      .expect(201);
    expect(corrected.body.data.items[0].findings).toBe(
      'Hallazgo corregido y ampliado.',
    );

    const receptionView = await request(app.getHttpServer())
      .get(`/api/imaging-orders/${orderId}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(200);
    expect(receptionView.body.data.status).toBe('COMPLETED');
    expect(receptionView.body.data.items[0].technique).toBeNull();
    expect(receptionView.body.data.items[0].findings).toBeNull();
    expect(receptionView.body.data.items[0].attachments).toEqual([]);

    const pdf = await request(app.getHttpServer())
      .get(`/api/imaging-orders/${orderId}/pdf`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');

    const download = await request(app.getHttpServer())
      .get(`/api/imaging-orders/${orderId}/attachments/${attachmentId}/download`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .expect(200);
    expect(download.headers['content-type']).toContain('application/pdf');

    const delivered = await request(app.getHttpServer())
      .post(`/api/imaging-orders/${orderId}/deliver`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ method: 'PRINT' })
      .expect(201);
    expect(delivered.body.data.deliveredAt).toBeTruthy();

    await request(app.getHttpServer())
      .delete(`/api/imaging-orders/${orderId}/attachments/${attachmentId}`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .expect(200);
    attachmentId = '';

    const start = new Date(Date.now() - 86_400_000).toISOString();
    const end = new Date(Date.now() + 86_400_000).toISOString();
    const adminReport = await request(app.getHttpServer())
      .get(`/api/reports/imaging?start=${start}&end=${end}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminReport.body.data.totalOrders).toBeGreaterThanOrEqual(1);
    expect(adminReport.body.data.financial).not.toBeNull();

    const imagingReport = await request(app.getHttpServer())
      .get(`/api/reports/imaging?start=${start}&end=${end}`)
      .set('Authorization', `Bearer ${imagingToken}`)
      .expect(200);
    expect(imagingReport.body.data.financial).toBeNull();

    await request(app.getHttpServer())
      .get(`/api/reports/imaging?start=${start}&end=${end}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(403);
  });
});
