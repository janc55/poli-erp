import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { Role } from '@poli-erp/database';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

process.env.NOTIFICATIONS_DRY_RUN = 'true';
process.env.NODE_ENV = 'test';

describe('Auth E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accessToken: string;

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated access to /patients', () => {
    return request(app.getHttpServer())
      .get('/api/patients')
      .expect(401);
  });

  it('logs in and returns tokens', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@unior.local', password: 'Admin123!' })
      .expect(201);

    expect(res.body.accessToken).toBeDefined();
    expect(res.body.refreshToken).toBeDefined();
    expect(res.body.user.email).toBe('admin@unior.local');
    accessToken = res.body.accessToken;
  });

  it('returns user info when authenticated', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body.email).toBe('admin@unior.local');
  });

  it('returns dashboard metrics when authenticated', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/reports/dashboard')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body.data).toHaveProperty('appointmentsToday');
    expect(res.body.data).toHaveProperty('appointmentsByStatus');
    expect(res.body.data).toHaveProperty('pendingLabOrders');
  });

  it('allows non-report roles to load their own dashboard', async () => {
    for (const [email, password] of [
      ['recepcion@unior.local', 'Recep123!'],
      ['farmacia@unior.local', 'Farma123!'],
    ]) {
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password })
        .expect(201);

      const res = await request(app.getHttpServer())
        .get('/api/reports/dashboard')
        .set('Authorization', `Bearer ${login.body.accessToken}`)
        .expect(200);

      expect(res.body.data).toHaveProperty('appointmentsByStatus');
      expect(res.body.data).toHaveProperty('waitingQueue');
    }
  });

  it('permite solicitar y completar el restablecimiento de contraseña', async () => {
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@unior.local' },
      select: { clinicId: true },
    });
    const timestamp = Date.now();
    const email = `reset-e2e-${timestamp}@unior.test`;
    const user = await prisma.user.create({
      data: {
        clinicId: admin.clinicId,
        email,
        password: await bcrypt.hash('OldPass123!', 10),
        firstName: 'Reset',
        lastName: 'E2E',
        dni: `R${timestamp}`,
        role: Role.RECEPTION,
      },
    });

    try {
      const forgot = await request(app.getHttpServer())
        .post('/api/auth/forgot-password')
        .send({ email })
        .expect(201);
      expect(forgot.body.message).toContain('instrucciones');
      expect(forgot.body.debugToken).toBeDefined();
      expect(forgot.body.debugToken).toHaveLength(64);

      const reset = await request(app.getHttpServer())
        .post('/api/auth/reset-password')
        .send({
          token: forgot.body.debugToken,
          newPassword: 'NewPass123!',
        })
        .expect(201);
      expect(reset.body.message).toContain('Contraseña actualizada');

      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password: 'OldPass123!' })
        .expect(401);

      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password: 'NewPass123!' })
        .expect(201);
      expect(login.body.accessToken).toBeDefined();
    } finally {
      await prisma.audit.deleteMany({ where: { userId: user.id } });
      await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
