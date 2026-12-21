import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ContactMessageStatus,
  Prisma,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { resolvePublicClinic } from '../../shared/clinic/public-clinic';
import {
  ContactMessageQueryDto,
  CreatePublicContactDto,
  UpdateContactMessageDto,
} from './dto/contact-message.dto';

const contactInclude = {
  handledBy: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
} satisfies Prisma.ContactMessageInclude;

@Injectable()
export class ContactsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async createPublic(dto: CreatePublicContactDto) {
    if (dto.website?.trim()) {
      throw new BadRequestException('Solicitud inválida');
    }
    const clinic = await resolvePublicClinic(this.prisma);
    const created = await this.prisma.contactMessage.create({
      data: {
        clinicId: clinic.id,
        name: dto.name.trim(),
        phone: dto.phone.trim(),
        email: dto.email?.trim().toLowerCase() || null,
        service: dto.service.trim(),
        message: dto.message?.trim() || null,
      },
      select: { id: true },
    });
    return {
      success: true,
      data: {
        id: created.id,
        message:
          'Consulta registrada. El personal de recepción se pondrá en contacto contigo.',
      },
    };
  }

  async findAll(clinicId: string, query: ContactMessageQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const search = query.search?.trim();

    const where: Prisma.ContactMessageWhereInput = {
      clinicId,
      ...(query.status && { status: query.status }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { service: { contains: search, mode: 'insensitive' } },
          { message: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.contactMessage.findMany({
        where,
        skip,
        take: limit,
        include: contactInclude,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.contactMessage.count({ where }),
    ]);

    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(clinicId: string, id: string) {
    const contact = await this.prisma.contactMessage.findFirst({
      where: { id, clinicId },
      include: contactInclude,
    });
    if (!contact) throw new NotFoundException('Mensaje de contacto no encontrado');
    return { success: true, data: contact };
  }

  async update(
    clinicId: string,
    userId: string,
    id: string,
    dto: UpdateContactMessageDto,
  ) {
    const existing = await this.prisma.contactMessage.findFirst({
      where: { id, clinicId },
    });
    if (!existing) throw new NotFoundException('Mensaje de contacto no encontrado');
    if (dto.status === undefined && dto.notes === undefined) {
      throw new BadRequestException('Indica un estado o una nota de seguimiento');
    }

    const data: Prisma.ContactMessageUncheckedUpdateInput = {};
    const now = new Date();
    if (dto.status) {
      data.status = dto.status;
      if (dto.status === ContactMessageStatus.NEW) {
        data.readAt = null;
        data.attendedAt = null;
        data.handledById = null;
      }
      if (dto.status === ContactMessageStatus.READ && !existing.readAt) {
        data.readAt = now;
      }
      if (dto.status === ContactMessageStatus.ATTENDED) {
        if (!existing.readAt) data.readAt = now;
        data.attendedAt = existing.attendedAt ?? now;
        data.handledById = userId;
      }
    }
    if (dto.notes !== undefined) {
      data.notes = dto.notes.trim() || null;
    }

    const updated = await this.prisma.contactMessage.update({
      where: { id },
      data,
      include: contactInclude,
    });

    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'ContactMessage',
      entityId: id,
      oldData: { status: existing.status, notes: existing.notes },
      newData: {
        status: updated.status,
        notes: updated.notes,
        handledById: updated.handledById,
      },
    });

    return { success: true, data: updated };
  }
}
