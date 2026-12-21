import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { zonedParts } from '../../shared/time/clinic-time';
import { resolvePublicClinic } from '../../shared/clinic/public-clinic';
import {
  AdminNewsQueryDto,
  AdminPromotionQueryDto,
  CreateNewsDto,
  CreatePromotionDto,
  PublicNewsQueryDto,
  UpdateNewsDto,
  UpdatePromotionDto,
} from './dto/site-content.dto';

function baseSlug(value: string) {
  const slug = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || 'publicacion';
}

function parseDateOnly(value: string | null | undefined) {
  if (!value) return null;
  const dateKey = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new BadRequestException('Fecha inválida');
  }
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestException('Fecha inválida');
  }
  return date;
}

function dateOnlyKey(date: Date | null) {
  return date ? date.toISOString().slice(0, 10) : null;
}

@Injectable()
export class SiteContentService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  // ─── Público ──────────────────────────────────────────────────────

  async publicNews(query: PublicNewsQueryDto) {
    const clinic = await resolvePublicClinic(this.prisma);
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 6, 50);
    const skip = (page - 1) * limit;
    const now = new Date();
    const where: Prisma.NewsArticleWhereInput = {
      clinicId: clinic.id,
      published: true,
      AND: [
        {
          OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
        },
      ],
      ...(query.category && { category: query.category }),
    };

    const [data, total] = await Promise.all([
      this.prisma.newsArticle.findMany({
        where,
        select: {
          id: true,
          slug: true,
          title: true,
          excerpt: true,
          coverImageUrl: true,
          category: true,
          featured: true,
          publishedAt: true,
          createdAt: true,
        },
        orderBy: [{ featured: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.newsArticle.count({ where }),
    ]);

    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async publicNewsBySlug(slug: string) {
    const clinic = await resolvePublicClinic(this.prisma);
    const now = new Date();
    const article = await this.prisma.newsArticle.findFirst({
      where: {
        clinicId: clinic.id,
        slug,
        published: true,
        OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
      },
    });
    if (!article) throw new NotFoundException('Noticia no encontrada');
    return { success: true, data: article };
  }

  async publicPromotions() {
    const clinic = await resolvePublicClinic(this.prisma);
    const todayKey = zonedParts(new Date(), clinic.timezone).dateKey;
    const promotions = await this.prisma.promotion.findMany({
      where: { clinicId: clinic.id, isActive: true },
      orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
    });
    const data = promotions.filter((promo) => {
      const start = dateOnlyKey(promo.startDate);
      const end = dateOnlyKey(promo.endDate);
      return (!start || start <= todayKey) && (!end || end >= todayKey);
    });
    return { success: true, data };
  }

  // ─── Administración de noticias ───────────────────────────────────

  private async uniqueNewsSlug(
    clinicId: string,
    source: string,
    excludeId?: string,
  ) {
    const base = baseSlug(source);
    for (let attempt = 1; attempt <= 50; attempt += 1) {
      const candidate = attempt === 1 ? base : `${base}-${attempt}`;
      const existing = await this.prisma.newsArticle.findFirst({
        where: {
          clinicId,
          slug: candidate,
          ...(excludeId && { id: { not: excludeId } }),
        },
        select: { id: true },
      });
      if (!existing) return candidate;
    }
    return `${base}-${Date.now()}`;
  }

  private async uniquePromotionSlug(
    clinicId: string,
    source: string,
    excludeId?: string,
  ) {
    const base = baseSlug(source);
    for (let attempt = 1; attempt <= 50; attempt += 1) {
      const candidate = attempt === 1 ? base : `${base}-${attempt}`;
      const existing = await this.prisma.promotion.findFirst({
        where: {
          clinicId,
          slug: candidate,
          ...(excludeId && { id: { not: excludeId } }),
        },
        select: { id: true },
      });
      if (!existing) return candidate;
    }
    return `${base}-${Date.now()}`;
  }

  async adminNews(clinicId: string, query: AdminNewsQueryDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;
    const where: Prisma.NewsArticleWhereInput = {
      clinicId,
      ...(query.status === 'published' && { published: true }),
      ...(query.status === 'draft' && { published: false }),
      ...(query.search?.trim() && {
        OR: [
          { title: { contains: query.search.trim(), mode: 'insensitive' } },
          { slug: { contains: query.search.trim(), mode: 'insensitive' } },
          { category: { contains: query.search.trim(), mode: 'insensitive' } },
        ],
      }),
    };
    const [data, total] = await Promise.all([
      this.prisma.newsArticle.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.newsArticle.count({ where }),
    ]);
    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async adminNewsOne(clinicId: string, id: string) {
    const article = await this.prisma.newsArticle.findFirst({
      where: { id, clinicId },
    });
    if (!article) throw new NotFoundException('Noticia no encontrada');
    return { success: true, data: article };
  }

  async createNews(clinicId: string, actorId: string, dto: CreateNewsDto) {
    const slug = await this.uniqueNewsSlug(
      clinicId,
      dto.slug?.trim() || dto.title,
    );
    const published = dto.published ?? false;
    const publishedAt =
      parseDateOnly(dto.publishedAt) ?? (published ? new Date() : null);
    const article = await this.prisma.newsArticle.create({
      data: {
        clinicId,
        slug,
        title: dto.title.trim(),
        excerpt: dto.excerpt?.trim() || null,
        content: dto.content.trim(),
        coverImageUrl: dto.coverImageUrl?.trim() || null,
        category: dto.category?.trim() || null,
        published,
        publishedAt,
        featured: dto.featured ?? false,
        seoTitle: dto.seoTitle?.trim() || null,
        seoDescription: dto.seoDescription?.trim() || null,
      },
    });
    await this.audit.log({
      userId: actorId,
      action: 'CREATE',
      entity: 'NewsArticle',
      entityId: article.id,
      newData: article,
    });
    return { success: true, data: article };
  }

  async updateNews(
    clinicId: string,
    actorId: string,
    id: string,
    dto: UpdateNewsDto,
  ) {
    const existing = await this.prisma.newsArticle.findFirst({
      where: { id, clinicId },
    });
    if (!existing) throw new NotFoundException('Noticia no encontrada');

    const data: Prisma.NewsArticleUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.slug !== undefined && dto.slug.trim()) {
      data.slug = await this.uniqueNewsSlug(clinicId, dto.slug, id);
    }
    if (dto.excerpt !== undefined) data.excerpt = dto.excerpt?.trim() || null;
    if (dto.content !== undefined) data.content = dto.content.trim();
    if (dto.coverImageUrl !== undefined) {
      data.coverImageUrl = dto.coverImageUrl?.trim() || null;
    }
    if (dto.category !== undefined) data.category = dto.category?.trim() || null;
    if (dto.featured !== undefined) data.featured = dto.featured;
    if (dto.seoTitle !== undefined) data.seoTitle = dto.seoTitle?.trim() || null;
    if (dto.seoDescription !== undefined) {
      data.seoDescription = dto.seoDescription?.trim() || null;
    }
    if (dto.publishedAt !== undefined) {
      data.publishedAt = parseDateOnly(dto.publishedAt);
    }
    if (dto.published !== undefined) {
      data.published = dto.published;
      if (dto.published && !existing.publishedAt && dto.publishedAt === undefined) {
        data.publishedAt = new Date();
      }
    }

    const updated = await this.prisma.newsArticle.update({
      where: { id },
      data,
    });
    await this.audit.log({
      userId: actorId,
      action: 'UPDATE',
      entity: 'NewsArticle',
      entityId: id,
      oldData: existing,
      newData: updated,
    });
    return { success: true, data: updated };
  }

  async deleteNews(clinicId: string, actorId: string, id: string) {
    const existing = await this.prisma.newsArticle.findFirst({
      where: { id, clinicId },
    });
    if (!existing) throw new NotFoundException('Noticia no encontrada');
    await this.prisma.newsArticle.delete({ where: { id } });
    await this.audit.log({
      userId: actorId,
      action: 'DELETE',
      entity: 'NewsArticle',
      entityId: id,
      oldData: existing,
    });
    return { success: true, message: 'Noticia eliminada' };
  }

  // ─── Administración de promociones ────────────────────────────────

  async adminPromotions(clinicId: string, query: AdminPromotionQueryDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;
    const where: Prisma.PromotionWhereInput = {
      clinicId,
      ...(query.status === 'active' && { isActive: true }),
      ...(query.status === 'inactive' && { isActive: false }),
      ...(query.search?.trim() && {
        OR: [
          { title: { contains: query.search.trim(), mode: 'insensitive' } },
          { slug: { contains: query.search.trim(), mode: 'insensitive' } },
          {
            shortDescription: {
              contains: query.search.trim(),
              mode: 'insensitive',
            },
          },
        ],
      }),
    };
    const [data, total] = await Promise.all([
      this.prisma.promotion.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.promotion.count({ where }),
    ]);
    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async adminPromotionOne(clinicId: string, id: string) {
    const promo = await this.prisma.promotion.findFirst({
      where: { id, clinicId },
    });
    if (!promo) throw new NotFoundException('Promoción no encontrada');
    return { success: true, data: promo };
  }

  async createPromotion(
    clinicId: string,
    actorId: string,
    dto: CreatePromotionDto,
  ) {
    const startDate = parseDateOnly(dto.startDate);
    const endDate = parseDateOnly(dto.endDate);
    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestException(
        'La fecha de inicio no puede ser posterior a la fecha de fin',
      );
    }
    const slug = await this.uniquePromotionSlug(
      clinicId,
      dto.slug?.trim() || dto.title,
    );
    const promo = await this.prisma.promotion.create({
      data: {
        clinicId,
        slug,
        title: dto.title.trim(),
        shortDescription: dto.shortDescription.trim(),
        fullDescription: dto.fullDescription?.trim() || null,
        imageUrl: dto.imageUrl?.trim() || null,
        discountPercentage:
          dto.discountPercentage !== undefined && dto.discountPercentage !== null
            ? new Prisma.Decimal(dto.discountPercentage)
            : null,
        validityNotes: dto.validityNotes?.trim() || null,
        startDate,
        endDate,
        isActive: dto.isActive ?? true,
        isFeatured: dto.isFeatured ?? false,
      },
    });
    await this.audit.log({
      userId: actorId,
      action: 'CREATE',
      entity: 'Promotion',
      entityId: promo.id,
      newData: promo,
    });
    return { success: true, data: promo };
  }

  async updatePromotion(
    clinicId: string,
    actorId: string,
    id: string,
    dto: UpdatePromotionDto,
  ) {
    const existing = await this.prisma.promotion.findFirst({
      where: { id, clinicId },
    });
    if (!existing) throw new NotFoundException('Promoción no encontrada');

    const data: Prisma.PromotionUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.slug !== undefined && dto.slug.trim()) {
      data.slug = await this.uniquePromotionSlug(clinicId, dto.slug, id);
    }
    if (dto.shortDescription !== undefined) {
      data.shortDescription = dto.shortDescription.trim();
    }
    if (dto.fullDescription !== undefined) {
      data.fullDescription = dto.fullDescription?.trim() || null;
    }
    if (dto.imageUrl !== undefined) data.imageUrl = dto.imageUrl?.trim() || null;
    if (dto.discountPercentage !== undefined) {
      data.discountPercentage =
        dto.discountPercentage === null
          ? null
          : new Prisma.Decimal(dto.discountPercentage);
    }
    if (dto.validityNotes !== undefined) {
      data.validityNotes = dto.validityNotes?.trim() || null;
    }
    if (dto.startDate !== undefined) data.startDate = parseDateOnly(dto.startDate);
    if (dto.endDate !== undefined) data.endDate = parseDateOnly(dto.endDate);
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.isFeatured !== undefined) data.isFeatured = dto.isFeatured;

    const nextStart =
      dto.startDate !== undefined
        ? parseDateOnly(dto.startDate)
        : existing.startDate;
    const nextEnd =
      dto.endDate !== undefined ? parseDateOnly(dto.endDate) : existing.endDate;
    if (nextStart && nextEnd && nextStart > nextEnd) {
      throw new BadRequestException(
        'La fecha de inicio no puede ser posterior a la fecha de fin',
      );
    }

    const updated = await this.prisma.promotion.update({
      where: { id },
      data,
    });
    await this.audit.log({
      userId: actorId,
      action: 'UPDATE',
      entity: 'Promotion',
      entityId: id,
      oldData: existing,
      newData: updated,
    });
    return { success: true, data: updated };
  }

  async deletePromotion(clinicId: string, actorId: string, id: string) {
    const existing = await this.prisma.promotion.findFirst({
      where: { id, clinicId },
    });
    if (!existing) throw new NotFoundException('Promoción no encontrada');
    await this.prisma.promotion.delete({ where: { id } });
    await this.audit.log({
      userId: actorId,
      action: 'DELETE',
      entity: 'Promotion',
      entityId: id,
      oldData: existing,
    });
    return { success: true, message: 'Promoción eliminada' };
  }
}
