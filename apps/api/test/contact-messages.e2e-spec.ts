import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';

process.env.NOTIFICATIONS_DRY_RUN = 'true';
process.env.NODE_ENV = 'test';

describe('Buzón de contactos del sitio E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let receptionToken = '';
  let doctorToken = '';
  const suffix = `${Date.now()}`;
  const marker = `Contacto E2E ${suffix}`;
  let contactId = '';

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

    const stale = await prisma.contactMessage.findMany({
      where: { name: { contains: `Contacto E2E ${suffix}` } },
      select: { id: true },
    });
    if (stale.length > 0) {
      const ids = stale.map((item) => item.id);
      await prisma.audit.deleteMany({ where: { entityId: { in: ids } } });
      await prisma.contactMessage.deleteMany({ where: { id: { in: ids } } });
    }

    const login = async (email: string, password: string) => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password })
        .expect(201);
      return response.body.accessToken as string;
    };
    receptionToken = await login('recepcion@unior.local', 'Recep123!');
    doctorToken = await login('doctor@unior.local', 'Doctor123!');
  });

  afterAll(async () => {
    if (prisma && contactId) {
      await prisma.audit.deleteMany({ where: { entityId: contactId } });
      await prisma.contactMessage.deleteMany({ where: { id: contactId } });
    }
    await app?.close();
  });

  it('registra la consulta pública y la muestra en el buzón', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/public/contact')
      .send({
        name: marker,
        phone: `7${suffix.slice(-7)}`,
        email: `contacto-${suffix}@example.com`,
        service: 'Cardiología',
        message: 'Quisiera información sobre horarios y costos.',
      })
      .expect(201);
    contactId = created.body.data.id as string;
    expect(contactId).toBeTruthy();
    expect(created.body.data.message).toContain('recepción');

    const listed = await request(app.getHttpServer())
      .get(`/api/contacts?search=${encodeURIComponent(suffix)}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(200);
    const item = listed.body.data.find(
      (row: { id: string }) => row.id === contactId,
    );
    expect(item).toBeDefined();
    expect(item.name).toBe(marker);
    expect(item.status).toBe('NEW');
    expect(item.service).toBe('Cardiología');
    expect(item.message).toContain('horarios');

    const detail = await request(app.getHttpServer())
      .get(`/api/contacts/${contactId}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(200);
    expect(detail.body.data.email).toBe(`contacto-${suffix}@example.com`);

    const markedRead = await request(app.getHttpServer())
      .patch(`/api/contacts/${contactId}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ status: 'READ', notes: 'Llamar por la tarde' })
      .expect(200);
    expect(markedRead.body.data.status).toBe('READ');
    expect(markedRead.body.data.readAt).toBeTruthy();
    expect(markedRead.body.data.notes).toBe('Llamar por la tarde');

    const attended = await request(app.getHttpServer())
      .patch(`/api/contacts/${contactId}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ status: 'ATTENDED', notes: 'Se agendó cita' })
      .expect(200);
    expect(attended.body.data.status).toBe('ATTENDED');
    expect(attended.body.data.attendedAt).toBeTruthy();
    expect(attended.body.data.handledBy?.email).toBe('recepcion@unior.local');

    const audit = await prisma.audit.findFirst({
      where: { entity: 'ContactMessage', entityId: contactId },
    });
    expect(audit).toBeTruthy();
  });

  it('rechaza honeypot y solicitudes públicas inválidas', async () => {
    await request(app.getHttpServer())
      .post('/api/public/contact')
      .send({
        name: marker,
        phone: '70000000',
        service: 'Cardiología',
        website: 'https://spam.example',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/public/contact')
      .send({ name: 'X', service: 'Cardiología' })
      .expect(400);
  });

  it('protege el buzón por permiso y valida actualizaciones', async () => {
    await request(app.getHttpServer())
      .get('/api/contacts')
      .set('Authorization', `Bearer ${doctorToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/contacts')
      .expect(401);

    await request(app.getHttpServer())
      .patch(`/api/contacts/${contactId}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({})
      .expect(400);

    const archived = await request(app.getHttpServer())
      .patch(`/api/contacts/${contactId}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ status: 'ARCHIVED' })
      .expect(200);
    expect(archived.body.data.status).toBe('ARCHIVED');
  });
});
