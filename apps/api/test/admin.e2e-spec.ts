import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

describe('Admin E2E', () => {
  let app: INestApplication;
  let superToken: string;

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

    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@unior.local', password: 'Admin123!' })
      .expect(201);
    superToken = login.body.accessToken as string;
  });

  afterAll(async () => {
    await app.close();
  });

  it('lists the system roles with their permissions', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/roles')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data).toHaveLength(10);

    const doctor = res.body.data.find(
      (entry: { role: string }) => entry.role === 'DOCTOR',
    );
    expect(doctor).toBeDefined();
    expect(doctor.permissions).toContain('appointments:read');
    expect(doctor.permissions).toContain('imaging:read');
    const imaging = res.body.data.find(
      (entry: { role: string }) => entry.role === 'IMAGING',
    );
    expect(imaging).toBeDefined();
    expect(imaging.permissions).toContain('imaging:validate');
  });

  it('lists the permission catalog', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/permissions')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(44);
    const codes = res.body.data.map((permission: { code: string }) => permission.code);
    expect(codes).toContain('patients:read');
    expect(codes).toContain('accounting:close');
  });

  it('keeps the Super Admin role immutable', async () => {
    await request(app.getHttpServer())
      .put('/api/roles/SUPER_ADMIN/permissions')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ permissionCodes: [] })
      .expect(400);
  });

  it('updates a role permission set', async () => {
    const roles = await request(app.getHttpServer())
      .get('/api/roles')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);

    const lab = roles.body.data.find(
      (entry: { role: string }) => entry.role === 'LAB',
    );

    await request(app.getHttpServer())
      .put('/api/roles/LAB/permissions')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ permissionCodes: lab.permissions })
      .expect(200);
  });

  it('prevents an admin from editing role permissions', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin2@unior.local', password: 'Admin123!' })
      .expect(201);

    await request(app.getHttpServer())
      .put('/api/roles/LAB/permissions')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .send({ permissionCodes: [] })
      .expect(403);
  });

  it('rejects role management for non-admin users', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'doctor@unior.local', password: 'Doctor123!' })
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/roles')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(403);
  });

  it('allows a super admin to edit email, CI and password', async () => {
    const suffix = Date.now();
    const created = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        email: `temp-${suffix}@unior.local`,
        password: 'TempPass123!',
        firstName: 'Temporal',
        lastName: 'Prueba',
        dni: `T-${suffix}`,
        role: 'RECEPTION',
      })
      .expect(201);

    const id = created.body.data.id as string;

    await request(app.getHttpServer())
      .put(`/api/users/${id}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        email: `temp-edit-${suffix}@unior.local`,
        dni: `TE-${suffix}`,
        phone: '70000000',
        password: 'NuevaPass123!',
        role: 'RECEPTION',
      })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: `temp-edit-${suffix}@unior.local`,
        password: 'NuevaPass123!',
      })
      .expect(201);

    const prisma = app.get(PrismaService);
    await prisma.audit.deleteMany({ where: { userId: id } });
    await prisma.user.delete({ where: { id } });
  });

  it('prevents an admin from creating another super admin', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin2@unior.local', password: 'Admin123!' })
      .expect(201);

    const suffix = Date.now();
    await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .send({
        email: `super-temp-${suffix}@unior.local`,
        password: 'TempPass123!',
        firstName: 'Super',
        lastName: 'Temporal',
        dni: `ST-${suffix}`,
        role: 'SUPER_ADMIN',
      })
      .expect(403);
  });
});
