import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

process.env.NOTIFICATIONS_DRY_RUN = 'true';
process.env.NODE_ENV = 'test';

describe('Edición de pacientes E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let receptionToken = '';
  const suffix = `${Date.now()}`;
  let patientId = '';
  let otherPatientId = '';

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

    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'recepcion@unior.local', password: 'Recep123!' })
      .expect(201);
    receptionToken = login.body.accessToken as string;

    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@unior.local' },
      select: { clinicId: true },
    });
    const dni = `E2E-EDIT-${suffix}`;
    const created = await request(app.getHttpServer())
      .post('/api/patients')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        dni,
        firstName: 'Paciente',
        lastName: 'Edición E2E',
        birthDate: '1990-01-01',
        gender: 'MALE',
        phone: '70000100',
      })
      .expect(201);
    patientId = created.body.data.id as string;

    const other = await prisma.patient.create({
      data: {
        clinicId: admin.clinicId,
        dni: `E2E-OTHER-${suffix}`,
        firstName: 'Otro',
        lastName: 'Paciente',
        birthDate: new Date('1985-01-01T00:00:00.000Z'),
        gender: 'FEMALE',
        phone: '70000101',
      },
      select: { id: true },
    });
    otherPatientId = other.id;
  });

  afterAll(async () => {
    if (prisma) {
      const ids = [patientId, otherPatientId].filter(Boolean);
      if (ids.length > 0) {
        await prisma.audit.deleteMany({ where: { entityId: { in: ids } } });
        await prisma.patient.deleteMany({ where: { id: { in: ids } } });
      }
    }
    await app?.close();
  });

  it('permite editar todos los datos del paciente y valida DNI duplicado', async () => {
    const updated = await request(app.getHttpServer())
      .put(`/api/patients/${patientId}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        dni: `E2E-EDIT-${suffix}`,
        firstName: 'Paciente Actualizado',
        lastName: 'Edición E2E',
        birthDate: '1991-02-03',
        gender: 'FEMALE',
        phone: '71111111',
        phone2: '72222222',
        email: `edit-${suffix}@example.com`,
        maritalStatus: 'MARRIED',
        bloodType: 'O_POSITIVE',
        nationality: 'Boliviana',
        occupation: 'Docente',
        address: 'Calle Prueba 123',
        city: 'La Paz',
        province: 'Murillo',
        postalCode: '0000',
        emergencyContactName: 'Contacto Emergencia',
        emergencyContactPhone: '73333333',
        emergencyContactRelation: 'Hermana',
        allergies: 'Penicilina',
        chronicDiseases: 'Ninguna',
        notes: 'Nota actualizada',
      })
      .expect(200);
    expect(updated.body.data.firstName).toBe('Paciente Actualizado');
    expect(updated.body.data.gender).toBe('FEMALE');
    expect(updated.body.data.phone2).toBe('72222222');
    expect(updated.body.data.bloodType).toBe('O_POSITIVE');
    expect(updated.body.data.emergencyContactRelation).toBe('Hermana');
    expect(updated.body.data.notes).toBe('Nota actualizada');

    const duplicate = await prisma.patient.findUniqueOrThrow({
      where: { id: otherPatientId },
      select: { dni: true },
    });
    await request(app.getHttpServer())
      .put(`/api/patients/${patientId}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ dni: duplicate.dni })
      .expect(409);

    const audit = await prisma.audit.findFirst({
      where: {
        entity: 'Patient',
        entityId: patientId,
        action: 'UPDATE',
      },
    });
    expect(audit).toBeTruthy();
  });
});
