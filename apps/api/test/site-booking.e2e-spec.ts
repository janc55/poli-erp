import { Test, type TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppointmentStatus, Gender } from '@poli-erp/database';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { zonedParts } from '../src/shared/time/clinic-time';

function addDaysKey(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

function dayOfWeekKey(dateKey: string) {
  return new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
}

describe('Sitio público y reserva en línea (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken = '';
  let receptionToken = '';
  let clinicId = '';
  let clinicTimezone = 'America/La_Paz';

  const stamp = Date.now();
  const tracked = {
    appointmentIds: [] as string[],
    patientIds: [] as string[],
    newsIds: [] as string[],
    promotionIds: [] as string[],
    newsSlugs: [] as string[],
    promotionSlugs: [] as string[],
    holidayIds: [] as string[],
  };

  const notificationsMock = {
    onAppointmentCreated: jest.fn().mockResolvedValue(undefined),
    onAppointmentConfirmed: jest.fn().mockResolvedValue(undefined),
  };

  function server() {
    return app.getHttpServer();
  }

  async function login(email: string, password: string) {
    const response = await request(server())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(201);
    return response.body.accessToken as string;
  }

  async function publicSpecialties() {
    const response = await request(server())
      .get('/api/public/booking/specialties')
      .expect(200);
    return response.body.data as Array<{
      id: string;
      code: string;
      name: string;
      doctors: Array<{ id: string; firstName: string; lastName: string }>;
    }>;
  }

  async function findOpenSlot(excludeDateTimes: string[] = []) {
    const todayKey = zonedParts(new Date(), clinicTimezone).dateKey;
    for (let offset = 1; offset <= 30; offset += 1) {
      const dateKey = addDaysKey(todayKey, offset);
      const weekday = dayOfWeekKey(dateKey);
      if (weekday === 0 || weekday === 6) continue;
      const response = await request(server())
        .get('/api/public/booking/availability')
        .query({ doctorId: traumaDoctorId, date: dateKey });
      if (response.status !== 200) continue;
      if (response.body.data?.isHoliday) continue;
      const slots = (response.body.data?.slots ?? []) as Array<{
        time: string;
        dateTime: string;
        duration: number;
      }>;
      const slot = slots.find(
        (item) => !excludeDateTimes.includes(item.dateTime),
      );
      if (slot) return { dateKey, slot };
    }
    throw new Error('No se encontró un horario libre para la prueba');
  }

  let traumaSpecialtyId = '';
  let traumaDoctorId = '';

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(NotificationsService)
      .useValue(notificationsMock)
      .compile();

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

    const clinic = await prisma.clinic.findFirstOrThrow({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    clinicId = clinic.id;
    clinicTimezone = clinic.timezone || 'America/La_Paz';

    adminToken = await login('admin@unior.local', 'Admin123!');
    receptionToken = await login('recepcion@unior.local', 'Recep123!');
    const specialties = await publicSpecialties();
    const trauma = specialties.find((item) => item.code === 'TRAUMA');
    expect(trauma).toBeDefined();
    expect(trauma?.doctors.length).toBeGreaterThan(0);
    traumaSpecialtyId = trauma!.id;

    const doctorsResponse = await request(server())
      .get('/api/public/booking/doctors')
      .query({ specialtyId: traumaSpecialtyId })
      .expect(200);
    const traumaDoctor = (
      doctorsResponse.body.data as Array<{ id: string; role?: string }>
    )[0];
    expect(traumaDoctor).toBeDefined();
    traumaDoctorId = traumaDoctor.id;
  });

  afterAll(async () => {
    if (prisma) {
      if (tracked.holidayIds.length) {
        await prisma.holiday.deleteMany({
          where: { id: { in: tracked.holidayIds } },
        });
      }
      if (tracked.appointmentIds.length) {
        await prisma.notificationMessage.deleteMany({
          where: { appointmentId: { in: tracked.appointmentIds } },
        });
        await prisma.appointment.deleteMany({
          where: { id: { in: tracked.appointmentIds } },
        });
      }
      if (tracked.patientIds.length) {
        await prisma.patient.deleteMany({
          where: { id: { in: tracked.patientIds } },
        });
      }
      const contentIds = [...tracked.newsIds, ...tracked.promotionIds];
      if (tracked.newsIds.length) {
        await prisma.newsArticle.deleteMany({
          where: { id: { in: tracked.newsIds } },
        });
      }
      if (tracked.promotionIds.length) {
        await prisma.promotion.deleteMany({
          where: { id: { in: tracked.promotionIds } },
        });
      }
      if (tracked.newsSlugs.length) {
        await prisma.newsArticle.deleteMany({
          where: { clinicId, slug: { in: tracked.newsSlugs } },
        });
      }
      if (tracked.promotionSlugs.length) {
        await prisma.promotion.deleteMany({
          where: { clinicId, slug: { in: tracked.promotionSlugs } },
        });
      }
      if (contentIds.length) {
        await prisma.audit.deleteMany({
          where: { entityId: { in: contentIds } },
        });
      }
    }
    if (app) await app.close();
  });

  beforeEach(() => {
    notificationsMock.onAppointmentCreated.mockClear();
    notificationsMock.onAppointmentConfirmed.mockClear();
  });

  it('expone especialidades y médicos públicos activos, incluida Traumatología', async () => {
    const specialties = await publicSpecialties();
    expect(specialties.map((item) => item.code)).toContain('TRAUMA');
    expect(specialties.every((item) => item.doctors.length > 0)).toBe(true);

    const doctors = await request(server())
      .get('/api/public/booking/doctors')
      .query({ specialtyId: traumaSpecialtyId })
      .expect(200);
    expect(doctors.body.success).toBe(true);
    expect(Array.isArray(doctors.body.data)).toBe(true);
    expect(
      (doctors.body.data as Array<{ id: string }>).some(
        (doctor) => doctor.id === traumaDoctorId,
      ),
    ).toBe(true);
  });

  it('calcula disponibilidad respetando feriados y el límite de 60 días', async () => {
    const todayKey = zonedParts(new Date(), clinicTimezone).dateKey;
    const holidayDateKey = addDaysKey(todayKey, 45);
    const holidayId = `test-holiday-${stamp}`;
    tracked.holidayIds.push(holidayId);

    await prisma.holiday.create({
      data: {
        id: holidayId,
        clinicId,
        name: 'Feriado de prueba',
        date: new Date(`${holidayDateKey}T00:00:00.000Z`),
      },
    });

    const holidayResponse = await request(server())
      .get('/api/public/booking/availability')
      .query({ doctorId: traumaDoctorId, date: holidayDateKey })
      .expect(200);
    expect(holidayResponse.body.data.isHoliday).toBe(true);
    expect(holidayResponse.body.data.slots).toEqual([]);

    const outOfRange = await request(server())
      .get('/api/public/booking/availability')
      .query({
        doctorId: traumaDoctorId,
        date: addDaysKey(todayKey, 61),
      })
      .expect(400);
    expect(outOfRange.body.message).toContain('60');

    const missingDoctor = await request(server())
      .get('/api/public/booking/availability')
      .query({
        doctorId: '00000000-0000-0000-0000-000000000000',
        date: addDaysKey(todayKey, 1),
      })
      .expect(404);
    expect(missingDoctor.status).toBe(404);
  });

  it('publica solo noticias visibles y promociones vigentes, y protege la administración', async () => {
    const now = new Date();
    const past = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
    const future = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const uniqueTitle = `Noticia pública ${stamp}`;

    const createNews = async (payload: Record<string, unknown>) => {
      const response = await request(server())
        .post('/api/site-content/news')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload)
        .expect(201);
      tracked.newsIds.push(response.body.data.id);
      tracked.newsSlugs.push(response.body.data.slug);
      return response.body.data as {
        id: string;
        slug: string;
        title: string;
        published: boolean;
        content: string;
      };
    };

    const published = await createNews({
      title: uniqueTitle,
      content: 'Contenido de prueba suficientemente largo para la noticia.',
      excerpt: 'Resumen de prueba',
      category: 'Salud',
      published: true,
      publishedAt: past,
    });
    const draft = await createNews({
      title: `Borrador ${stamp}`,
      content: 'Contenido de borrador que no debe ser visible al público.',
      published: false,
    });
    const scheduled = await createNews({
      title: `Programada ${stamp}`,
      content: 'Contenido programado para el futuro que aún no se publica.',
      published: true,
      publishedAt: future,
    });
    const duplicateSlug = await createNews({
      title: uniqueTitle,
      content: 'Segunda noticia con el mismo título para verificar slug único.',
      published: false,
    });
    expect(duplicateSlug.slug).not.toBe(published.slug);
    expect(duplicateSlug.slug.startsWith(published.slug)).toBe(true);

    const publicList = await request(server())
      .get('/api/public/news')
      .query({ limit: 50, page: 1 })
      .expect(200);
    const publicIds = (
      publicList.body.data as Array<{ id: string }>
    ).map((item) => item.id);
    expect(publicIds).toContain(published.id);
    expect(publicIds).not.toContain(draft.id);
    expect(publicIds).not.toContain(scheduled.id);

    await request(server())
      .get(`/api/public/news/${draft.slug}`)
      .expect(404);
    await request(server())
      .get(`/api/public/news/${scheduled.slug}`)
      .expect(404);
    const detail = await request(server())
      .get(`/api/public/news/${published.slug}`)
      .expect(200);
    expect(detail.body.data.content).toContain('Contenido de prueba');

    await request(server())
      .get('/api/site-content/news')
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(403);
    await request(server()).get('/api/site-content/news').expect(401);

    const updated = await request(server())
      .put(`/api/site-content/news/${draft.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: draft.title,
        excerpt: null,
        coverImageUrl: null,
        category: null,
        content: draft.content,
        published: true,
      })
      .expect(200);
    expect(updated.body.data.published).toBe(true);
    expect(updated.body.data.excerpt).toBeNull();
    expect(updated.body.data.publishedAt).toBeTruthy();
    await request(server())
      .get(`/api/public/news/${draft.slug}`)
      .expect(200);

    const promotionInputs = [
      {
        title: `Promo vigente ${stamp}`,
        shortDescription: 'Beneficio vigente de prueba',
        discountPercentage: 15,
        startDate: addDaysKey(
          zonedParts(now, clinicTimezone).dateKey,
          -1,
        ),
        endDate: addDaysKey(zonedParts(now, clinicTimezone).dateKey, 1),
        isActive: true,
      },
      {
        title: `Promo vencida ${stamp}`,
        shortDescription: 'Beneficio vencido de prueba',
        endDate: addDaysKey(zonedParts(now, clinicTimezone).dateKey, -1),
        isActive: true,
      },
      {
        title: `Promo futura ${stamp}`,
        shortDescription: 'Beneficio futuro de prueba',
        startDate: addDaysKey(zonedParts(now, clinicTimezone).dateKey, 2),
        isActive: true,
      },
      {
        title: `Promo inactiva ${stamp}`,
        shortDescription: 'Beneficio inactivo de prueba',
        isActive: false,
      },
    ];

    const promotions: Array<{ id: string; slug: string }> = [];
    for (const payload of promotionInputs) {
      const response = await request(server())
        .post('/api/site-content/promotions')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload)
        .expect(201);
      tracked.promotionIds.push(response.body.data.id);
      tracked.promotionSlugs.push(response.body.data.slug);
      promotions.push(response.body.data);
    }

    const publicPromotions = await request(server())
      .get('/api/public/promotions')
      .expect(200);
    const activeIds = (
      publicPromotions.body.data as Array<{ id: string }>
    ).map((item) => item.id);
    expect(activeIds).toContain(promotions[0].id);
    expect(activeIds).not.toContain(promotions[1].id);
    expect(activeIds).not.toContain(promotions[2].id);
    expect(activeIds).not.toContain(promotions[3].id);

    await request(server())
      .post('/api/site-content/promotions')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send(promotionInputs[0])
      .expect(403);
  });

  it('reserva como solicitud pendiente y recepción confirma sin permitir doble cita', async () => {
    const { slot } = await findOpenSlot();
    const dni = `T${stamp}`.slice(0, 18);
    const email = `publico.${stamp}@example.com`;

    const response = await request(server())
      .post('/api/public/booking/appointments')
      .send({
        doctorId: traumaDoctorId,
        specialtyId: traumaSpecialtyId,
        dateTime: slot.dateTime,
        reason: 'Dolor lumbar de prueba',
        dni,
        firstName: 'Andrea',
        lastName: 'Quispe',
        birthDate: '1992-04-18T12:00:00.000Z',
        gender: Gender.FEMALE,
        phone: '71234567',
        email,
      })
      .expect(201);

    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe(AppointmentStatus.SCHEDULED);
    expect(response.body.data.requiresConfirmation).toBe(true);
    expect(response.body.data.code).toHaveLength(8);
    expect(response.body.data.id).toBeTruthy();
    const appointmentId = response.body.data.id as string;
    tracked.appointmentIds.push(appointmentId);

    const appointment = await prisma.appointment.findUniqueOrThrow({
      where: { id: appointmentId },
      include: { patient: true },
    });
    tracked.patientIds.push(appointment.patientId);

    expect(appointment.bookedOnline).toBe(true);
    expect(appointment.status).toBe(AppointmentStatus.SCHEDULED);
    expect(appointment.reason).toBe('Dolor lumbar de prueba');
    expect(appointment.patient.dni).toBe(dni);
    expect(appointment.patient.email).toBe(email);
    expect(appointment.patient.firstName).toBe('Andrea');

    expect(notificationsMock.onAppointmentCreated).toHaveBeenCalledTimes(1);
    expect(notificationsMock.onAppointmentCreated).toHaveBeenCalledWith(
      appointment.id,
    );

    const dateKey = zonedParts(
      new Date(appointment.dateTime),
      clinicTimezone,
    ).dateKey;
    const availabilityWithPending = await request(server())
      .get('/api/public/booking/availability')
      .query({ doctorId: traumaDoctorId, date: dateKey })
      .expect(200);
    expect(
      (
        availabilityWithPending.body.data.slots as Array<{
          dateTime: string;
        }>
      ).some((item) => item.dateTime === slot.dateTime),
    ).toBe(true);

    // El mismo paciente no puede duplicar su solicitud en el mismo horario.
    await request(server())
      .post('/api/public/booking/appointments')
      .send({
        doctorId: traumaDoctorId,
        specialtyId: traumaSpecialtyId,
        dateTime: slot.dateTime,
        dni,
        firstName: 'Andrea',
        lastName: 'Quispe',
        birthDate: '1992-04-18T12:00:00.000Z',
        gender: Gender.FEMALE,
        phone: '71234567',
        email,
      })
      .expect(409);

    // Otro paciente puede solicitar el mismo horario mientras está pendiente.
    const competing = await request(server())
      .post('/api/public/booking/appointments')
      .send({
        doctorId: traumaDoctorId,
        specialtyId: traumaSpecialtyId,
        dateTime: slot.dateTime,
        dni: `D${stamp}`.slice(0, 18),
        firstName: 'Otro',
        lastName: 'Paciente',
        birthDate: '1988-01-10T12:00:00.000Z',
        gender: Gender.MALE,
        phone: '70000001',
        email: `otro.${stamp}@example.com`,
      })
      .expect(201);
    expect(competing.body.data.status).toBe(AppointmentStatus.SCHEDULED);
    tracked.appointmentIds.push(competing.body.data.id);
    const competingAppointment = await prisma.appointment.findUniqueOrThrow({
      where: { id: competing.body.data.id },
    });
    tracked.patientIds.push(competingAppointment.patientId);

    // Recepción confirma la primera solicitud.
    const confirmed = await request(server())
      .post(`/api/appointments/${appointmentId}/confirm`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(201);
    expect(confirmed.body.data.status).toBe(AppointmentStatus.CONFIRMED);
    expect(notificationsMock.onAppointmentConfirmed).toHaveBeenCalledWith(
      appointmentId,
    );

    // La segunda solicitud ya no puede confirmarse en el mismo horario.
    await request(server())
      .post(`/api/appointments/${competing.body.data.id}/confirm`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(409);
    const stillPending = await prisma.appointment.findUniqueOrThrow({
      where: { id: competing.body.data.id },
    });
    expect(stillPending.status).toBe(AppointmentStatus.SCHEDULED);

    const refreshed = await request(server())
      .get('/api/public/booking/availability')
      .query({
        doctorId: traumaDoctorId,
        date: dateKey,
      })
      .expect(200);
    expect(
      (refreshed.body.data.slots as Array<{ dateTime: string }>).some(
        (item) => item.dateTime === slot.dateTime,
      ),
    ).toBe(false);
  });

  it('reutiliza pacientes existentes sin sobrescribir sus datos y rechaza honeypot', async () => {
    const existingDni = `E${stamp}`.slice(0, 18);
    const existing = await prisma.patient.create({
      data: {
        clinicId,
        dni: existingDni,
        firstName: 'Original',
        lastName: 'Registrado',
        birthDate: new Date('1980-02-02T12:00:00.000Z'),
        gender: Gender.MALE,
        phone: '70000000',
        email: 'original@example.com',
      },
    });
    tracked.patientIds.push(existing.id);

    const firstSlot = await findOpenSlot();
    const response = await request(server())
      .post('/api/public/booking/appointments')
      .send({
        doctorId: traumaDoctorId,
        specialtyId: traumaSpecialtyId,
        dateTime: firstSlot.slot.dateTime,
        dni: existingDni,
        firstName: 'Nombre Nuevo',
        lastName: 'Apellido Nuevo',
        birthDate: '1999-09-09T12:00:00.000Z',
        gender: Gender.FEMALE,
        phone: '79999999',
        email: 'nuevo@example.com',
      })
      .expect(201);
    tracked.appointmentIds.push(response.body.data.id);

    const appointment = await prisma.appointment.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(appointment.patientId).toBe(existing.id);

    const unchanged = await prisma.patient.findUniqueOrThrow({
      where: { id: existing.id },
    });
    expect(unchanged.firstName).toBe('Original');
    expect(unchanged.lastName).toBe('Registrado');
    expect(unchanged.phone).toBe('70000000');
    expect(unchanged.email).toBe('original@example.com');
    expect(unchanged.birthDate.toISOString()).toBe(
      '1980-02-02T12:00:00.000Z',
    );

    const honeypotSlot = await findOpenSlot([
      firstSlot.slot.dateTime,
      appointment.dateTime.toISOString(),
    ]);
    await request(server())
      .post('/api/public/booking/appointments')
      .send({
        doctorId: traumaDoctorId,
        specialtyId: traumaSpecialtyId,
        dateTime: honeypotSlot.slot.dateTime,
        dni: `H${stamp}`.slice(0, 18),
        firstName: 'Bot',
        lastName: 'Prueba',
        birthDate: '1990-01-01T12:00:00.000Z',
        gender: Gender.OTHER,
        phone: '71111111',
        email: `bot.${stamp}@example.com`,
        website: 'https://spam.example.com',
      })
      .expect(400);
  });
});

