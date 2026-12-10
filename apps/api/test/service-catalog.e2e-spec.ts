import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

describe('Service catalog E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token = '';
  let serviceId = '';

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
    token = login.body.accessToken as string;
  });

  afterAll(async () => {
    if (serviceId) {
      await prisma.audit.deleteMany({ where: { entityId: serviceId } });
      await prisma.serviceCatalogItem.deleteMany({ where: { id: serviceId } });
    }
    await app?.close();
  });

  it('generates the code from the area and rejects free-form codes', async () => {
    const invalid = await request(app.getHttpServer())
      .post('/api/service-catalog')
      .set('Authorization', `Bearer ${token}`)
      .send({
        code: 'LO-QUE-YO-QUIERA',
        area: 'LABORATORY',
        name: 'Servicio inválido',
        price: 100,
      });
    expect(invalid.status).toBe(400);

    const created = await request(app.getHttpServer())
      .post('/api/service-catalog')
      .set('Authorization', `Bearer ${token}`)
      .send({
        area: 'LABORATORY',
        name: 'Perfil lipídico de prueba',
        description: 'Servicio temporal de prueba',
        price: 120,
      })
      .expect(201);

    serviceId = created.body.data.id as string;
    expect(created.body.data.area).toBe('LABORATORY');
    expect(created.body.data.code).toMatch(/^LAB-[A-HJ-NP-Z2-9]{6}$/);
  });

  it('keeps the generated code immutable when editing', async () => {
    const before = await request(app.getHttpServer())
      .get(`/api/service-catalog/${serviceId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const updated = await request(app.getHttpServer())
      .put(`/api/service-catalog/${serviceId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Perfil lipídico actualizado', price: 150 })
      .expect(200);

    expect(updated.body.data.code).toBe(before.body.data.code);
    expect(updated.body.data.area).toBe('LABORATORY');
    expect(updated.body.data.name).toBe('Perfil lipídico actualizado');
  });
});
