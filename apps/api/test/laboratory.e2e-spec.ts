import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { Gender } from '@poli-erp/database';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

describe('Laboratory E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken = '';
  let receptionToken = '';
  let labToken = '';
  let patientId = '';
  let glucoseExamId = '';
  let glucoseAnalyteId = '';
  let restrictedExamId = '';
  let restrictedServiceItemId = '';
  let orderId = '';
  let serviceOrderId = '';
  let supplyProductId = '';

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
    labToken = await login('lab@unior.local', 'Lab123!');

    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@unior.local' },
      select: { clinicId: true },
    });
    const patient = await prisma.patient.create({
      data: {
        clinicId: admin.clinicId,
        dni: `E2E-LAB-${Date.now()}`,
        firstName: 'Paciente',
        lastName: 'Laboratorio E2E',
        birthDate: new Date('1990-01-01T00:00:00.000Z'),
        gender: Gender.MALE,
        phone: '70000002',
      },
      select: { id: true },
    });
    patientId = patient.id;

    const glucose = await prisma.labExamType.findFirstOrThrow({
      where: {
        code: 'EXA-G4T8R2',
        isActive: true,
        requiresMedicalOrder: false,
      },
      include: { analytes: true },
    });
    glucoseExamId = glucose.id;
    glucoseAnalyteId = glucose.analytes[0].id;
  });

  afterAll(async () => {
    if (prisma) {
      if (serviceOrderId) {
        await prisma.audit.deleteMany({ where: { entityId: serviceOrderId } });
        await prisma.serviceOrder.deleteMany({ where: { id: serviceOrderId } });
      }
      if (orderId) {
        await prisma.audit.deleteMany({ where: { entityId: orderId } });
        await prisma.labOrder.deleteMany({ where: { id: orderId } });
      }
      if (restrictedExamId) {
        await prisma.audit.deleteMany({
          where: { entityId: restrictedExamId },
        });
        await prisma.labExamType.deleteMany({ where: { id: restrictedExamId } });
      }
      if (restrictedServiceItemId) {
        await prisma.audit.deleteMany({
          where: { entityId: restrictedServiceItemId },
        });
        await prisma.serviceCatalogItem.deleteMany({
          where: { id: restrictedServiceItemId },
        });
      }
      if (supplyProductId) {
        await prisma.labExamSupply.deleteMany({
          where: { productId: supplyProductId },
        });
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
        await prisma.audit.deleteMany({
          where: { entityId: supplyProductId },
        });
        await prisma.product.deleteMany({ where: { id: supplyProductId } });
      }
      if (patientId) {
        await prisma.audit.deleteMany({ where: { entityId: patientId } });
        await prisma.patient.deleteMany({ where: { id: patientId } });
      }
    }
    await app?.close();
  });

  it('crea examen con código automático e impide pedirlo directo si requiere orden médica', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/lab-orders/exam-types')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Examen restringido E2E',
        category: 'Pruebas',
        sampleType: 'SUERO',
        price: 50,
        requiresMedicalOrder: true,
        analytes: [
          {
            code: 'TST',
            name: 'Analito de prueba',
            unit: 'mg/dL',
            valueType: 'NUMBER',
            referenceMin: 1,
            referenceMax: 5,
          },
        ],
      })
      .expect(201);

    restrictedExamId = created.body.data.id;
    restrictedServiceItemId = created.body.data.serviceCatalogItemId;
    expect(created.body.data.code).toMatch(/^EXA-[A-HJ-NP-Z2-9]{6}$/);
    expect(created.body.data.serviceCatalogItem.code).toMatch(
      /^LAB-[A-HJ-NP-Z2-9]{6}$/,
    );

    const rejected = await request(app.getHttpServer())
      .post('/api/lab-orders')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        source: 'DIRECT',
        patientId,
        items: [{ examTypeId: restrictedExamId }],
      });
    expect(rejected.status).toBe(400);
  });

  it('crea orden directa, genera orden de servicio y bloquea muestra sin adelanto', async () => {
    const product = await request(app.getHttpServer())
      .post('/api/inventory/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Reactivo glucosa E2E ${Date.now()}`,
        category: 'MEDICAL_SUPPLY',
        unit: 'prueba',
        purchasePrice: 1,
        salePrice: 2,
        stock: 10,
        minStock: 1,
      })
      .expect(201);
    supplyProductId = product.body.data.id;

    await request(app.getHttpServer())
      .put(`/api/lab-orders/exam-types/${glucoseExamId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ supplies: [{ productId: supplyProductId, quantity: 2 }] })
      .expect(200);

    const created = await request(app.getHttpServer())
      .post('/api/lab-orders')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        source: 'DIRECT',
        patientId,
        priority: 'ROUTINE',
        items: [{ examTypeId: glucoseExamId }],
      })
      .expect(201);

    orderId = created.body.data.id;
    serviceOrderId = created.body.data.serviceOrder?.id;
    expect(orderId).toBeTruthy();
    expect(created.body.data.orderNumber).toMatch(/^LAB-\d{4}-\d{6}$/);
    expect(created.body.data.status).toBe('REQUESTED');
    expect(created.body.data.serviceOrder?.status).toBe('PENDING_PAYMENT');
    expect(Number(created.body.data.items[0].unitPrice)).toBeGreaterThan(0);

    await request(app.getHttpServer())
      .post(`/api/lab-orders/${orderId}/collect`)
      .set('Authorization', `Bearer ${labToken}`)
      .send({ notes: 'Intento sin pago' })
      .expect(409);
  });

  it('flujo de laboratorio: adelanto, muestra, resultados, validación y PDF', async () => {
    expect(serviceOrderId).toBeTruthy();
    await prisma.serviceOrder.update({
      where: { id: serviceOrderId },
      data: {
        status: 'PARTIALLY_PAID',
        paidAmount: 20,
        balance: 15,
      },
    });

    const collected = await request(app.getHttpServer())
      .post(`/api/lab-orders/${orderId}/collect`)
      .set('Authorization', `Bearer ${labToken}`)
      .send({ notes: 'Muestra tomada en ayunas' })
      .expect(201);
    expect(collected.body.data.status).toBe('IN_PROGRESS');
    const itemId = collected.body.data.items[0].id as string;

    const productAfter = await prisma.product.findUniqueOrThrow({
      where: { id: supplyProductId },
    });
    expect(productAfter.stock).toBe(8);
    const movements = await prisma.inventoryMovement.findMany({
      where: { productId: supplyProductId, type: 'OUT' },
    });
    expect(movements).toHaveLength(1);
    expect(movements[0].type).toBe('OUT');
    expect(movements[0].quantity).toBe(2);
    expect(movements[0].reference).toBe(
      `LAB:${collected.body.data.orderNumber}`,
    );
    const opening = await prisma.inventoryMovement.findFirst({
      where: { productId: supplyProductId, type: 'OPENING' },
    });
    expect(opening?.quantity).toBe(10);

    await request(app.getHttpServer())
      .post(`/api/lab-orders/${orderId}/results`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        items: [
          {
            labOrderItemId: itemId,
            results: [{ analyteId: glucoseAnalyteId, valueNumeric: 95 }],
          },
        ],
      })
      .expect(403);

    const resulted = await request(app.getHttpServer())
      .post(`/api/lab-orders/${orderId}/results`)
      .set('Authorization', `Bearer ${labToken}`)
      .send({
        items: [
          {
            labOrderItemId: itemId,
            results: [{ analyteId: glucoseAnalyteId, valueNumeric: 95 }],
          },
        ],
      })
      .expect(201);
    expect(resulted.body.data.items[0].status).toBe('ENTERED');
    expect(resulted.body.data.items[0].results[0].flag).toBe('NORMAL');

    const validated = await request(app.getHttpServer())
      .post(`/api/lab-orders/${orderId}/validate`)
      .set('Authorization', `Bearer ${labToken}`)
      .send({})
      .expect(201);
    expect(validated.body.data.status).toBe('COMPLETED');
    expect(validated.body.data.items[0].status).toBe('VALIDATED');

    const corrected = await request(app.getHttpServer())
      .post(`/api/lab-orders/${orderId}/items/${itemId}/correct`)
      .set('Authorization', `Bearer ${labToken}`)
      .send({
        reason: 'Valor corregido por repetición de muestra',
        results: [{ analyteId: glucoseAnalyteId, valueNumeric: 150 }],
      })
      .expect(201);
    expect(corrected.body.data.status).toBe('COMPLETED');
    expect(corrected.body.data.items[0].status).toBe('VALIDATED');
    expect(corrected.body.data.items[0].results[0].flag).toBe('HIGH');
    expect(corrected.body.data.items[0].corrections[0].reason).toBe(
      'Valor corregido por repetición de muestra',
    );

    const receptionView = await request(app.getHttpServer())
      .get(`/api/lab-orders/${orderId}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(200);
    expect(receptionView.body.data.status).toBe('COMPLETED');
    expect(receptionView.body.data.items[0].results).toEqual([]);

    const pdf = await request(app.getHttpServer())
      .get(`/api/lab-orders/${orderId}/pdf`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');

    const start = new Date(Date.now() - 86_400_000).toISOString();
    const end = new Date(Date.now() + 86_400_000).toISOString();
    const adminReport = await request(app.getHttpServer())
      .get(`/api/reports/laboratory?start=${start}&end=${end}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminReport.body.data.totalOrders).toBeGreaterThanOrEqual(1);
    expect(adminReport.body.data.financial).not.toBeNull();

    const labReport = await request(app.getHttpServer())
      .get(`/api/reports/laboratory?start=${start}&end=${end}`)
      .set('Authorization', `Bearer ${labToken}`)
      .expect(200);
    expect(labReport.body.data.financial).toBeNull();

    await request(app.getHttpServer())
      .get(`/api/reports/laboratory?start=${start}&end=${end}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(403);
  });
});
