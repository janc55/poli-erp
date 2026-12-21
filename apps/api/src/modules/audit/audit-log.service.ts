import { Injectable } from '@nestjs/common';
import type { Prisma } from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditQueryDto } from './dto/audit-query.dto';

@Injectable()
export class AuditLogService {
  constructor(private prisma: PrismaService) {}

  async findAll(clinicId: string, query: AuditQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const createdAt: Prisma.DateTimeFilter = {};
    if (query.startDate) {
      createdAt.gte = new Date(`${query.startDate.slice(0, 10)}T00:00:00.000Z`);
    }
    if (query.endDate) {
      createdAt.lte = new Date(`${query.endDate.slice(0, 10)}T23:59:59.999Z`);
    }

    const search = query.search?.trim();
    const where: Prisma.AuditWhereInput = {
      user: { clinicId },
      ...(query.action && { action: query.action }),
      ...(query.entity && { entity: query.entity }),
      ...(query.userId && { userId: query.userId }),
      ...((query.startDate || query.endDate) && { createdAt }),
      ...(search && {
        OR: [
          { entity: { contains: search, mode: 'insensitive' } },
          { action: { contains: search, mode: 'insensitive' } },
          { entityId: { contains: search, mode: 'insensitive' } },
          { ipAddress: { contains: search } },
          { user: { email: { contains: search, mode: 'insensitive' } } },
          { user: { firstName: { contains: search, mode: 'insensitive' } } },
          { user: { lastName: { contains: search, mode: 'insensitive' } } },
        ],
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.audit.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              role: true,
            },
          },
        },
      }),
      this.prisma.audit.count({ where }),
    ]);

    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
