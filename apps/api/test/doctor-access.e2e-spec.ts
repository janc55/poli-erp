import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { Role } from '@poli-erp/database';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

describe('Doctor access E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken = '';
  let doctorToken = '';
  let doctorId = '';
  let ownPatientId = '';
  let otherPatientId = '';
  let ownAppointmentId = '';
  let otherDoctorAppointmentId = '';
  let recordId = '';
  const stamp = Date.now();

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

    const specialty = await prisma.specialty.findFirstOrThrow({
      where: { isActive: true },
      select: { id: true },
    });

    const doctor = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: `doctor-access-${stamp}@test.local`,
        password: 'DoctorTemp123!',
        firstName: 'Doctor',
        lastName: `Acceso ${stamp}`,
        dni: `DA-${stamp}`,
        role: 'DOCTOR',
        specialtyIds: [specialty.id],
      })
      .expect(201);
    doctorId = doctor.body.data.id;

    const schedules = Array.from({ length: 7 }, (_, dayOfWeek) => ({
      dayOfWeek,
      startTime: '08:00',
      endTime: '18:00',
      slotMinutes: 30,
    }));
    await request(app.getHttpServer())
      .post(`/api/users/${doctorId}/schedules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ schedules })
      .expect(201);

    const ownPatient = await request(app.getHttpServer())
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        dni: `DP-${stamp}`,
        firstName: 'Paciente',
        lastName: `Propio ${stamp}`,
        birthDate: '1990-01-01',
        gender: 'FEMALE',
        phone: '70000001',
        email: `patient-own-${stamp}@test.local`,
      })
      .expect(201);
    ownPatientId = ownPatient.body.data.id;

    const otherPatient = await request(app.getHttpServer())
      .post('/api/patients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        dni: `DO-${stamp}`,
        firstName: 'Paciente',
        lastName: `Ajeno ${stamp}`,
        birthDate: '1990-01-01',
        gender: 'MALE',
        phone: '70000002',
      })
      .expect(201);
    otherPatientId = otherPatient.body.data.id;

    const date = new Date();
    date.setUTCDate(date.getUTCDate() + 1);
    date.setUTCHours(14, 0, 0, 0);

    const appointment = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        patientId: ownPatientId,
        doctorId,
        specialtyId: specialty.id,
        dateTime: date.toISOString(),
        duration: 30,
      })
      .expect(201);
    ownAppointmentId = appointment.body.data.id;

    const demoDoctor = await prisma.user.findFirstOrThrow({
      where: { role: Role.DOCTOR, isActive: true, id: { not: doctorId } },
      select: { id: true },
    });

    const otherAppointment = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        patientId: ownPatientId,
        doctorId: demoDoctor.id,
        specialtyId: specialty.id,
        dateTime: date.toISOString(),
        duration: 30,
      })
      .expect(201);
    otherDoctorAppointmentId = otherAppointment.body.data.id;

    const doctorLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: `doctor-access-${stamp}@test.local`,
        password: 'DoctorTemp123!',
      })
      .expect(201);
    doctorToken = doctorLogin.body.accessToken;
  });

  afterAll(async () => {
    if (!prisma) {
      await app?.close();
      return;
    }
    const ids = [
      ownAppointmentId,
      otherDoctorAppointmentId,
      ownPatientId,
      otherPatientId,
      doctorId,
      recordId,
    ].filter(Boolean);
    const appointmentIds = [ownAppointmentId, otherDoctorAppointmentId].filter(Boolean);
    const patientIds = [ownPatientId, otherPatientId].filter(Boolean);
    await prisma.audit.deleteMany({
      where: {
        OR: [
          { entityId: { in: ids } },
          ...(doctorId ? [{ userId: doctorId }] : []),
        ],
      },
    });
    await prisma.appointment.deleteMany({
      where: {
        OR: [
          ...(appointmentIds.length ? [{ id: { in: appointmentIds } }] : []),
          ...(doctorId ? [{ doctorId }] : []),
          ...(patientIds.length ? [{ patientId: { in: patientIds } }] : []),
        ],
      },
    });
    await prisma.medicalRecordVersion.deleteMany({
      where: { medicalRecordId: recordId },
    });
    await prisma.medicalRecord.deleteMany({ where: { id: recordId } });
    await prisma.patient.deleteMany({
      where: { id: { in: patientIds } },
    });
    await prisma.user.deleteMany({ where: { id: doctorId } });
    await app?.close();
  });

  it('puede ver su propia cita pero no la de otro médico', async () => {
    await request(app.getHttpServer())
      .get(`/api/appointments/${ownAppointmentId}`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .expect(200);

    const other = await request(app.getHttpServer())
      .get(`/api/appointments/${otherDoctorAppointmentId}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect([403, 404]).toContain(other.status);
  });

  it('no puede crear citas ni desactivar pacientes', async () => {
    await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        patientId: ownPatientId,
        doctorId,
        specialtyId: (await prisma.specialty.findFirstOrThrow()).id,
        dateTime: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/patients/${ownPatientId}/deactivate`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .expect(403);
  });

  it('solo ve sus pacientes y no accede a facturación', async () => {
    const list = await request(app.getHttpServer())
      .get('/api/patients?limit=100')
      .set('Authorization', `Bearer ${doctorToken}`)
      .expect(200);
    const ids = (list.body.data as Array<{ id: string }>).map((p) => p.id);
    expect(ids).toContain(ownPatientId);
    expect(ids).not.toContain(otherPatientId);

    await request(app.getHttpServer())
      .get(`/api/patients/${ownPatientId}/billing`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .expect(403);
  });

  it('no accede a reportes financieros pero sí a los clínicos', async () => {
    const start = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const end = new Date().toISOString();
    await request(app.getHttpServer())
      .get(`/api/reports/financial?start=${start}&end=${end}`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/reports/clinical?start=${start}&end=${end}`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .expect(200);

    const dashboard = await request(app.getHttpServer())
      .get('/api/reports/dashboard')
      .set('Authorization', `Bearer ${doctorToken}`)
      .expect(200);
    expect(dashboard.body.data.appointmentsByStatus).toBeDefined();
    expect(dashboard.body.data.pendingBilling).toBeNull();
    expect(dashboard.body.data.todayRevenue).toBeNull();
  });

  it('valida la presión en español y permite editar con changeReason', async () => {
    const invalid = await request(app.getHttpServer())
      .post('/api/medical-records')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        patientId: ownPatientId,
        reason: 'Control',
        vitalSigns: { bloodPressureSystolic: 40 },
      });
    expect(invalid.status).toBe(400);
    expect(JSON.stringify(invalid.body)).toContain('presión sistólica');

    const created = await request(app.getHttpServer())
      .post('/api/medical-records')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        patientId: ownPatientId,
        reason: 'Control',
        vitalSigns: {
          bloodPressureSystolic: 120,
          bloodPressureDiastolic: 80,
        },
      })
      .expect(201);
    recordId = created.body.data.id;

    await request(app.getHttpServer())
      .put(`/api/medical-records/${recordId}`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        reason: 'Control actualizado',
        changeReason: 'Edición de prueba',
      })
      .expect(200);

    const versions = await request(app.getHttpServer())
      .get(`/api/medical-records/${recordId}/versions`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .expect(200);
    expect(versions.body.data[0].changeReason).toBe('Edición de prueba');
  });
});
