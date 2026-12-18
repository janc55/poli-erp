import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { Role } from '@poli-erp/database';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

describe('Flujo crítico E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken = '';
  let receptionToken = '';
  let clinicBToken = '';
  const stamp = Date.now();
  const created = {
    patientId: '',
    appointmentId: '',
    queueEntryId: '',
    medicalRecordId: '',
    prescriptionId: '',
    labOrderId: '',
    labExamTypeId: '',
    serviceOrderId: '',
    receiptId: '',
    journalEntryId: '',
    cashRegisterId: '',
    cashSessionId: '',
    clinicBId: '',
    clinicBPatientId: '',
    clinicBUserId: '',
  };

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
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);

    const adminLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@unior.local', password: 'Admin123!' })
      .expect(201);
    adminToken = adminLogin.body.accessToken;

    const receptionLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'recepcion@unior.local', password: 'Recep123!' })
      .expect(201);
    receptionToken = receptionLogin.body.accessToken;
  });

  afterAll(async () => {
    if (prisma) {
      const journalIds = [created.journalEntryId].filter(Boolean);
      const auditIds = [
        created.patientId,
        created.appointmentId,
        created.queueEntryId,
        created.medicalRecordId,
        created.prescriptionId,
        created.labOrderId,
        created.labExamTypeId,
        created.serviceOrderId,
        created.receiptId,
        created.cashSessionId,
        created.clinicBPatientId,
        created.clinicBUserId,
      ].filter(Boolean);

      if (auditIds.length || created.clinicBUserId) {
        await prisma.audit.deleteMany({
          where: {
            OR: [
              ...(auditIds.length ? [{ entityId: { in: auditIds } }] : []),
              ...(created.clinicBUserId
                ? [{ userId: created.clinicBUserId }]
                : []),
            ],
          },
        });
      }
      if (created.receiptId) {
        await prisma.paymentReceipt.deleteMany({
          where: { id: created.receiptId },
        });
      }
      if (created.cashSessionId) {
        await prisma.cashSession.deleteMany({
          where: { id: created.cashSessionId },
        });
      }
      if (created.cashRegisterId) {
        await prisma.cashRegister.deleteMany({
          where: { id: created.cashRegisterId },
        });
      }
      if (created.serviceOrderId) {
        await prisma.serviceOrder.deleteMany({
          where: { id: created.serviceOrderId },
        });
      }
      if (created.labOrderId) {
        await prisma.serviceOrder.deleteMany({
          where: { labOrderId: created.labOrderId },
        });
        await prisma.labOrder.deleteMany({ where: { id: created.labOrderId } });
      }
      if (created.prescriptionId) {
        await prisma.prescription.deleteMany({
          where: { id: created.prescriptionId },
        });
      }
      if (created.medicalRecordId) {
        await prisma.medicalRecord.deleteMany({
          where: { id: created.medicalRecordId },
        });
      }
      if (created.queueEntryId) {
        await prisma.queueEntry.deleteMany({
          where: { id: created.queueEntryId },
        });
      }
      if (created.appointmentId) {
        await prisma.appointment.deleteMany({
          where: { id: created.appointmentId },
        });
      }
      if (created.patientId) {
        await prisma.patient.deleteMany({ where: { id: created.patientId } });
      }
      if (created.labExamTypeId) {
        await prisma.labExamType.deleteMany({
          where: { id: created.labExamTypeId },
        });
      }
      if (journalIds.length) {
        await prisma.journalEntry.updateMany({
          where: { id: { in: journalIds } },
          data: { reversedEntryId: null },
        });
        await prisma.journalEntry.deleteMany({
          where: { id: { in: journalIds } },
        });
      }
      if (created.clinicBPatientId || created.clinicBUserId) {
        await prisma.document.deleteMany({
          where: { patientId: created.clinicBPatientId },
        });
        await prisma.patient.deleteMany({
          where: { id: created.clinicBPatientId },
        });
        await prisma.user.deleteMany({ where: { id: created.clinicBUserId } });
      }
      if (created.clinicBId) {
        await prisma.clinic.deleteMany({ where: { id: created.clinicBId } });
      }
    }
    await app?.close();
  });

  it('ejecuta el flujo paciente → cita → cola → HCE → receta/lab', async () => {
    const patient = await request(app.getHttpServer())
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        dni: `9${String(stamp).slice(-8)}`,
        firstName: 'E2E',
        lastName: `F13 ${stamp}`,
        birthDate: '1990-01-01',
        gender: 'MALE',
        phone: '70000000',
        email: `e2e-f13-${stamp}@test.local`,
      })
      .expect(201);
    created.patientId = patient.body.data.id;

    const doctor = await prisma.user.findFirstOrThrow({
      where: { role: Role.DOCTOR, isActive: true },
      select: { id: true },
    });
    const specialty = await prisma.specialty.findFirstOrThrow({
      where: { isActive: true },
      select: { id: true },
    });
    const room = await prisma.consultationRoom.findFirst({
      where: { isActive: true },
      select: { id: true },
    });

    const now = new Date();
    const appointmentDate = new Date(now);
    appointmentDate.setUTCDate(
      now.getUTCDate() + ((8 - now.getUTCDay()) % 7 || 7),
    );
    appointmentDate.setUTCHours(13, 0, 0, 0);

    const appointment = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        patientId: created.patientId,
        doctorId: doctor.id,
        specialtyId: specialty.id,
        ...(room && { roomId: room.id }),
        dateTime: appointmentDate.toISOString(),
        duration: 30,
        reason: 'E2E F13',
      })
      .expect(201);
    created.appointmentId = appointment.body.data.id;

    const notifications = await prisma.notificationMessage.findMany({
      where: { appointmentId: created.appointmentId },
      select: { type: true, recipient: true },
    });
    expect(notifications.some((item) => item.type === 'CONFIRMATION')).toBe(true);
    expect(notifications.some((item) => item.type === 'REMINDER')).toBe(true);
    expect(notifications[0]?.recipient).toContain('@test.local');

    const checkIn = await request(app.getHttpServer())
      .post(`/api/appointments/${created.appointmentId}/check-in`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    created.queueEntryId = checkIn.body.data.queueEntry.id;
    expect(checkIn.body.data.appointment.status).toBe('CHECKED_IN');

    const queue = await request(app.getHttpServer())
      .get('/api/queue')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(queue.body.data.map((item: { id: string }) => item.id)).toContain(
      created.queueEntryId,
    );

    const called = await request(app.getHttpServer())
      .post(`/api/queue/${created.queueEntryId}/call`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(called.body.data.status).toBe('IN_CONSULTATION');

    const record = await request(app.getHttpServer())
      .post('/api/medical-records')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        patientId: created.patientId,
        appointmentId: created.appointmentId,
        reason: 'Control E2E',
        vitalSigns: {
          bloodPressureSystolic: 120,
          bloodPressureDiastolic: 80,
          heartRate: 72,
          temperature: 36.5,
        },
        treatment: 'Reposo',
      })
      .expect(201);
    created.medicalRecordId = record.body.data.id;

    await request(app.getHttpServer())
      .patch(`/api/medical-records/${created.medicalRecordId}/sign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ signatureUrl: 'https://test.local/firma.png' })
      .expect(200);

    const prescription = await request(app.getHttpServer())
      .post('/api/prescriptions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        medicalRecordId: created.medicalRecordId,
        notes: 'E2E F13',
        items: [
          {
            medicationName: 'Paracetamol 500 mg',
            dosage: '1 tableta',
            frequency: 'Cada 8 horas',
            duration: '3 días',
            quantity: 9,
          },
        ],
      })
      .expect(201);
    created.prescriptionId = prescription.body.data.id;

    const examType = await prisma.labExamType.create({
      data: {
        clinicId: patient.body.data.clinicId,
        code: `E2E-F13-${stamp}`,
        name: 'Hemograma E2E F13',
        category: 'Laboratorio',
        price: 100,
        requiresMedicalOrder: false,
        analytes: {
          create: [
            {
              code: 'HGB',
              name: 'Hemoglobina',
              unit: 'g/dL',
              valueType: 'NUMBER',
              referenceMin: 12,
              referenceMax: 17,
            },
          ],
        },
      },
      include: { analytes: true },
    });
    created.labExamTypeId = examType.id;

    const labOrder = await request(app.getHttpServer())
      .post('/api/lab-orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        source: 'INTERNAL',
        medicalRecordId: created.medicalRecordId,
        notes: 'E2E F13',
        items: [{ examTypeId: created.labExamTypeId }],
      })
      .expect(201);
    created.labOrderId = labOrder.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/lab-orders/${created.labOrderId}/collect`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        notes: 'E2E',
        authorizeUnpaid: true,
        authorizationReason: 'Flujo E2E',
      })
      .expect(201);

    const results = await request(app.getHttpServer())
      .post(`/api/lab-orders/${created.labOrderId}/results`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [
          {
            labOrderItemId: labOrder.body.data.items[0].id,
            results: [
              {
                analyteId: examType.analytes[0].id,
                valueNumeric: 14.5,
              },
            ],
          },
        ],
      })
      .expect(201);
    expect(results.body.data.status).toBe('IN_PROGRESS');

    const validated = await request(app.getHttpServer())
      .post(`/api/lab-orders/${created.labOrderId}/validate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({})
      .expect(201);
    expect(validated.body.data.status).toBe('COMPLETED');
    const labNotification = await prisma.notificationMessage.findFirst({
      where: { labOrderId: created.labOrderId },
    });
    expect(labNotification?.type).toBe('LAB_RESULT_READY');

    const completed = await request(app.getHttpServer())
      .post(`/api/queue/${created.queueEntryId}/complete`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(completed.body.data.status).toBe('DONE');
  });

  it('genera orden, recibo, caja y asiento contable', async () => {
    const catalog = await prisma.serviceCatalogItem.findFirstOrThrow({
      where: { isActive: true },
      select: { id: true },
    });

    const order = await request(app.getHttpServer())
      .post(`/api/service-orders/from-appointment/${created.appointmentId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ serviceCatalogItemId: catalog.id })
      .expect(201);
    created.serviceOrderId = order.body.data.id;
    expect(Number(order.body.data.balance)).toBeGreaterThan(0);

    const register = await prisma.cashRegister.create({
      data: {
        clinicId: (
          await prisma.patient.findUniqueOrThrow({
            where: { id: created.patientId },
            select: { clinicId: true },
          })
        ).clinicId,
        name: `Caja E2E F13 ${stamp}`,
        code: `E2E-F13-${stamp}`,
      },
    });
    created.cashRegisterId = register.id;

    const session = await request(app.getHttpServer())
      .post('/api/cash-sessions/open')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ cashRegisterId: register.id, openingAmount: 100 })
      .expect(201);
    created.cashSessionId = session.body.data.id;

    const amount = Number(order.body.data.balance);
    const receipt = await request(app.getHttpServer())
      .post('/api/receipts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        serviceOrderId: created.serviceOrderId,
        cashSessionId: created.cashSessionId,
        amount,
        receivedAmount: amount,
        method: 'CASH',
        concept: 'Pago E2E F13',
      })
      .expect(201);
    created.receiptId = receipt.body.data.id;
    created.journalEntryId = receipt.body.data.journalEntryId;
    expect(created.journalEntryId).toBeTruthy();

    const journal = await request(app.getHttpServer())
      .get(`/api/accounting/journal-entries/${created.journalEntryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(journal.body.data.status).toBe('POSTED');
    expect(Number(journal.body.data.totalDebit)).toBeGreaterThan(0);

    const closed = await request(app.getHttpServer())
      .post(`/api/cash-sessions/${created.cashSessionId}/close`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ closingAmount: 100 + amount })
      .expect(201);
    expect(Number(closed.body.summary.difference)).toBe(0);
  });

  it('aplica RBAC y rechaza accesos indebidos', async () => {
    await request(app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/inventory/products')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        name: 'Producto no autorizado',
        category: 'MEDICATION_GENERIC',
        unit: 'unidad',
        purchasePrice: 1,
        salePrice: 2,
      })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/accounting/accounts')
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(403);
  });

  it('aísla datos entre clínicas (IDOR)', async () => {
    const clinicB = await prisma.clinic.create({
      data: {
        name: `Clínica E2E B ${stamp}`,
        code: `E2E-F13-B-${stamp}`,
        address: 'Calle B',
        city: 'La Paz',
        phone: '70000001',
        email: `clinic-b-${stamp}@test.local`,
      },
    });
    created.clinicBId = clinicB.id;

    const patientB = await prisma.patient.create({
      data: {
        clinicId: clinicB.id,
        dni: `8${String(stamp).slice(-8)}`,
        firstName: 'Paciente',
        lastName: 'Clínica B',
        birthDate: new Date('1985-05-05'),
        gender: 'FEMALE',
        phone: '70000002',
      },
    });
    created.clinicBPatientId = patientB.id;

    const password = 'ClinicB123!';
    const userB = await prisma.user.create({
      data: {
        clinicId: clinicB.id,
        email: `user-b-${stamp}@test.local`,
        password: await bcrypt.hash(password, 12),
        firstName: 'Usuario',
        lastName: 'Clínica B',
        dni: `7${String(stamp).slice(-8)}`,
        phone: '70000003',
        role: Role.RECEPTION,
      },
    });
    created.clinicBUserId = userB.id;

    const loginB = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: userB.email, password })
      .expect(201);
    clinicBToken = loginB.body.accessToken;

    await request(app.getHttpServer())
      .get(`/api/patients/${patientB.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/patients/${created.patientId}`)
      .set('Authorization', `Bearer ${clinicBToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/documents/patient/${patientB.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/medical-records/patient/${patientB.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });
});
