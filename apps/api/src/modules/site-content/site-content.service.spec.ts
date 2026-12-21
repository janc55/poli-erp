import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { SiteContentService } from './site-content.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';

const clinic = {
  id: 'clinic-1',
  name: 'Policonsultorio UNIOR',
  code: 'UNIOR-MAIN',
  timezone: 'America/La_Paz',
};

const mockPrisma = {
  clinic: { findFirst: jest.fn() },
  newsArticle: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  promotion: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
};

const mockAudit = { log: jest.fn().mockResolvedValue(undefined) };

describe('SiteContentService', () => {
  let service: SiteContentService;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-18T15:00:00.000Z'));
    mockPrisma.clinic.findFirst.mockResolvedValue(clinic);
    mockAudit.log.mockResolvedValue(undefined);
    service = new SiteContentService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('filtra promociones activas por fecha de vigencia en la zona horaria de la sede', async () => {
    mockPrisma.promotion.findMany.mockResolvedValue([
      {
        id: 'vigente',
        startDate: new Date('2026-12-18T00:00:00.000Z'),
        endDate: new Date('2026-12-18T00:00:00.000Z'),
        isActive: true,
      },
      {
        id: 'sin-fechas',
        startDate: null,
        endDate: null,
        isActive: true,
      },
      {
        id: 'futura',
        startDate: new Date('2026-12-19T00:00:00.000Z'),
        endDate: null,
        isActive: true,
      },
      {
        id: 'vencida',
        startDate: null,
        endDate: new Date('2026-12-17T00:00:00.000Z'),
        isActive: true,
      },
    ]);

    const result = await service.publicPromotions();

    expect(mockPrisma.promotion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { clinicId: 'clinic-1', isActive: true },
      }),
    );
    expect(result.data.map((item) => item.id)).toEqual([
      'vigente',
      'sin-fechas',
    ]);
  });

  it('oculta noticias no publicadas o programadas al consultar por slug', async () => {
    mockPrisma.newsArticle.findFirst.mockResolvedValue(null);

    await expect(service.publicNewsBySlug('borrador')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(mockPrisma.newsArticle.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          clinicId: clinic.id,
          slug: 'borrador',
          published: true,
        }),
      }),
    );
  });

  it('genera un slug único cuando el título ya está registrado', async () => {
    mockPrisma.newsArticle.findFirst
      .mockResolvedValueOnce({ id: 'existente' })
      .mockResolvedValueOnce(null);
    mockPrisma.newsArticle.create.mockImplementation(async ({ data }) => ({
      id: 'nueva',
      ...data,
    }));

    const result = await service.createNews('clinic-1', 'actor-1', {
      title: 'Noticia de prueba',
      content: 'Contenido suficiente para la noticia.',
      published: true,
      publishedAt: null,
    });

    expect(result.data.slug).toBe('noticia-de-prueba-2');
    expect(result.data.publishedAt).toEqual(new Date());
    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({ entity: 'NewsArticle', entityId: 'nueva' }),
    );
  });

  it('rechaza promociones con fecha de inicio posterior a la fecha de fin', async () => {
    await expect(
      service.createPromotion('clinic-1', 'actor-1', {
        title: 'Promoción inválida',
        shortDescription: 'Descripción de prueba',
        startDate: '2026-12-20',
        endDate: '2026-12-19',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockPrisma.promotion.create).not.toHaveBeenCalled();
  });

  it('permite limpiar campos opcionales de una noticia al actualizarla', async () => {
    mockPrisma.newsArticle.findFirst.mockResolvedValue({
      id: 'noticia-1',
      clinicId: 'clinic-1',
      slug: 'noticia-1',
      title: 'Título',
      excerpt: 'Resumen anterior',
      coverImageUrl: 'https://example.com/anterior.jpg',
      category: 'Salud',
      published: false,
      publishedAt: null,
      content: 'Contenido',
    });
    mockPrisma.newsArticle.update.mockImplementation(async ({ data }) => ({
      id: 'noticia-1',
      ...data,
    }));

    const result = await service.updateNews('clinic-1', 'actor-1', 'noticia-1', {
      title: 'Título actualizado',
      excerpt: null,
      coverImageUrl: null,
      category: null,
      content: 'Contenido actualizado',
      published: true,
    });

    expect(mockPrisma.newsArticle.update).toHaveBeenCalledWith({
      where: { id: 'noticia-1' },
      data: expect.objectContaining({
        title: 'Título actualizado',
        excerpt: null,
        coverImageUrl: null,
        category: null,
        published: true,
        publishedAt: new Date(),
      }),
    });
    expect(result.data.published).toBe(true);
  });
});
