import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

process.env.NOTIFICATIONS_DRY_RUN = 'true';
process.env.NODE_ENV = 'test';

jest.setTimeout(30_000);

describe('Bienvenida y cambio obligatorio de contraseña E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let superToken = '';
  let userId = '';
  const suffix = `${Date.now()}`;
  const email = `welcome-${suffix}@unior.local`;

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
      .send({ email: 'admin@unior.local', password: 'Admin123!' })
      .expect(201);
    superToken = login.body.accessToken as string;
  });

  afterAll(async () => {
    if (prisma && userId) {
      await prisma.audit.deleteMany({
        where: { OR: [{ entityId: userId }, { userId }] },
      });
      await prisma.refreshToken.deleteMany({ where: { userId } });
      await prisma.passwordResetToken.deleteMany({ where: { userId } });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    await app?.close();
  });

  it('genera contraseña temporal, envía bienvenida y obliga a cambiarla al entrar', async () => {
    await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        email: `nopass-${suffix}@unior.local`,
        firstName: 'Sin',
        lastName: 'Password',
        dni: `NP-${suffix}`,
        role: 'RECEPTION',
      })
      .expect(400);

    const created = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        email,
        firstName: 'Bienvenida',
        lastName: 'Prueba',
        dni: `WB-${suffix}`,
        role: 'RECEPTION',
        sendWelcomeEmail: true,
      })
      .expect(201);
    userId = created.body.data.id as string;
    const temporaryPassword = created.body.meta
      ?.debugTemporaryPassword as string;
    expect(temporaryPassword).toBeTruthy();
    expect(temporaryPassword.length).toBeGreaterThanOrEqual(12);
    expect(created.body.data.mustChangePassword).toBe(true);
    expect(created.body.meta.welcomeEmailSent).toBe(true);
    expect(created.body.message).toContain('correo de bienvenida');

    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    expect(stored.mustChangePassword).toBe(true);
    expect(await bcrypt.compare(temporaryPassword, stored.password)).toBe(true);

    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: temporaryPassword })
      .expect(201);
    const tempToken = login.body.accessToken as string;
    expect(login.body.user.mustChangePassword).toBe(true);

    await request(app.getHttpServer())
      .get('/api/patients')
      .set('Authorization', `Bearer ${tempToken}`)
      .expect(403);

    const me = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tempToken}`)
      .expect(200);
    expect(me.body.mustChangePassword).toBe(true);

    const changed = await request(app.getHttpServer())
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${tempToken}`)
      .send({
        currentPassword: temporaryPassword,
        newPassword: 'NuevaClave456!',
      })
      .expect(201);
    expect(changed.body.message).toContain('Contraseña actualizada');

    const meAfter = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tempToken}`)
      .expect(200);
    expect(meAfter.body.mustChangePassword).toBe(false);

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: temporaryPassword })
      .expect(401);

    const newLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: 'NuevaClave456!' })
      .expect(201);
    expect(newLogin.body.user.mustChangePassword).toBe(false);
    await request(app.getHttpServer())
      .get('/api/patients')
      .set('Authorization', `Bearer ${newLogin.body.accessToken}`)
      .expect(200);
  });
});
