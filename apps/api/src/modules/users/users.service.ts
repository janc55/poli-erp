import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import type { AuthUser } from '../../shared/decorators/current-user.decorator';
import {
  CreateUserDto,
  DoctorScheduleDto,
  UpdateUserDto,
} from './dto/user.dto';
import { PaginationQueryDto } from '../../shared/dto/pagination.dto';
import { randomInt } from 'crypto';
import { Role } from '@poli-erp/database';
import * as bcrypt from 'bcryptjs';
import {
  buildWelcomeEmail,
} from '../../shared/mail/email-layout';
import { sendTransactionalEmail } from '../../shared/mail/email-sender';

@Injectable()
export class UsersService {
  private readonly logger = new Logger('Users');

  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  private generateTemporaryPassword(length = 14): string {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const digits = '23456789';
    const symbols = '!@#$%*';
    const all = `${upper}${lower}${digits}${symbols}`;
    const pick = (source: string) => source[randomInt(source.length)];
    const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
    while (chars.length < length) chars.push(pick(all));
    for (let i = chars.length - 1; i > 0; i -= 1) {
      const j = randomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  }

  private getWebUrl(): string {
    return (
      process.env.WEB_URL ??
      process.env.NEXT_PUBLIC_ERP_URL ??
      'http://localhost:3000'
    ).replace(/\/+$/, '');
  }

  async findAll(clinicId: string, query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where = {
      clinicId,
      ...(query.search && {
        OR: [
          { email: { contains: query.search, mode: 'insensitive' as const } },
          { firstName: { contains: query.search, mode: 'insensitive' as const } },
          { lastName: { contains: query.search, mode: 'insensitive' as const } },
          { dni: { contains: query.search } },
        ],
      }),
      ...(query.status === 'active' && { isActive: true }),
      ...(query.status === 'inactive' && { isActive: false }),
    };

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          dni: true,
          phone: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
          lastLogin: true,
          profile: true,
          doctorSpecialties: { include: { specialty: true } },
          doctorSchedules: {
            where: { isActive: true },
            orderBy: { dayOfWeek: 'asc' },
          },
        },
        orderBy: { lastName: 'asc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findDoctors(clinicId: string) {
    const data = await this.prisma.user.findMany({
      where: {
        clinicId,
        isActive: true,
        role: { in: [Role.DOCTOR, Role.NURSE] },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
        doctorSpecialties: { include: { specialty: true } },
        doctorSchedules: { where: { isActive: true } },
      },
      orderBy: { lastName: 'asc' },
    });
    return { success: true, data };
  }

  async findOne(clinicId: string, id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, clinicId },
      include: {
        profile: true,
        doctorSpecialties: { include: { specialty: true } },
        doctorSchedules: { where: { isActive: true }, orderBy: { dayOfWeek: 'asc' } },
      },
    });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    const { password: _, ...safe } = user;
    return { success: true, data: safe };
  }

  private assertCanAssignRole(actor: AuthUser, role?: Role) {
    if (role === Role.SUPER_ADMIN && actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Solo un Super Admin puede asignar el rol de Super Admin',
      );
    }
  }

  private assertCanManageTarget(actor: AuthUser, targetRole: Role) {
    if (targetRole === Role.SUPER_ADMIN && actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Solo un Super Admin puede administrar a otro Super Admin',
      );
    }
  }

  private async ensureSuperAdminRemains(clinicId: string, excludeId: string) {
    const remaining = await this.prisma.user.count({
      where: {
        clinicId,
        role: Role.SUPER_ADMIN,
        isActive: true,
        deletedAt: null,
        NOT: { id: excludeId },
      },
    });
    if (remaining === 0) {
      throw new BadRequestException(
        'Debe quedar al menos un Super Admin activo en el sistema',
      );
    }
  }

  async create(clinicId: string, actor: AuthUser, dto: CreateUserDto) {
    this.assertCanAssignRole(actor, dto.role);
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email: dto.email }, { dni: dto.dni }] },
    });
    if (existing) throw new ConflictException('Email o CI ya registrados');

    const welcome = dto.sendWelcomeEmail === true;
    if (!dto.password && !welcome) {
      throw new BadRequestException(
        'La contraseña es obligatoria si no se envía correo de bienvenida',
      );
    }
    const plainPassword = dto.password ?? this.generateTemporaryPassword();
    const hash = await bcrypt.hash(plainPassword, 12);

    const user = await this.prisma.user.create({
      data: {
        clinicId,
        email: dto.email,
        password: hash,
        mustChangePassword: welcome,
        firstName: dto.firstName,
        lastName: dto.lastName,
        dni: dto.dni,
        phone: dto.phone,
        role: dto.role ?? Role.RECEPTION,
        profile: {
          create: {
            title: dto.title,
            licenseNumber: dto.licenseNumber,
          },
        },
        ...(dto.specialtyIds?.length && {
          doctorSpecialties: {
            create: dto.specialtyIds.map((sid) => ({ specialtyId: sid })),
          },
        }),
        ...(dto.schedules?.length && {
          doctorSchedules: {
            create: dto.schedules.map((s) => ({
              dayOfWeek: s.dayOfWeek,
              startTime: s.startTime,
              endTime: s.endTime,
              slotMinutes: s.slotMinutes ?? 30,
            })),
          },
        }),
      },
      include: { profile: true },
    });

    const { password: _, ...safe } = user;

    if (!welcome) {
      await this.audit.log({
        userId: actor.id,
        action: 'CREATE',
        entity: 'User',
        entityId: user.id,
        newData: safe,
      });
      return { success: true, data: safe };
    }

    let welcomeEmailSent = false;
    let provider: string | null = null;
    let emailError: string | null = null;
    const loginUrl = `${this.getWebUrl()}/login`;
    const emailContent = buildWelcomeEmail({
      firstName: dto.firstName,
      email: dto.email,
      temporaryPassword: plainPassword,
      loginUrl,
    });
    try {
      const delivery = await sendTransactionalEmail({
        to: dto.email,
        subject: emailContent.subject,
        html: emailContent.html,
        text: emailContent.text,
      });
      welcomeEmailSent = true;
      provider = delivery.provider;
    } catch (error) {
      emailError = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `No se pudo enviar el correo de bienvenida a ${dto.email}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    await this.audit.log({
      userId: actor.id,
      action: 'CREATE',
      entity: 'User',
      entityId: user.id,
      newData: { ...safe, welcomeEmailSent },
    });

    const dryRunDebug =
      welcomeEmailSent &&
      provider === 'dry-run' &&
      process.env.NODE_ENV !== 'production'
        ? { debugTemporaryPassword: plainPassword }
        : {};

    return {
      success: true,
      data: safe,
      message: welcomeEmailSent
        ? `Usuario creado. Se envió el correo de bienvenida a ${dto.email}.`
        : 'Usuario creado, pero no se pudo enviar el correo de bienvenida. Puedes definir una nueva contraseña desde Editar usuario.',
      meta: {
        welcomeEmailSent,
        provider,
        ...(emailError ? { welcomeEmailError: true } : {}),
        ...dryRunDebug,
      },
    };
  }

  async update(clinicId: string, actor: AuthUser, id: string, dto: UpdateUserDto) {
    const existing = await this.findOne(clinicId, id);
    const target = existing.data;

    this.assertCanManageTarget(actor, target.role);
    this.assertCanAssignRole(actor, dto.role);

    if (id === actor.id && dto.role && dto.role !== target.role) {
      throw new BadRequestException('No puedes cambiar tu propio rol');
    }

    if (
      target.role === Role.SUPER_ADMIN &&
      dto.role &&
      dto.role !== Role.SUPER_ADMIN
    ) {
      await this.ensureSuperAdminRemains(clinicId, id);
    }

    if (dto.email || dto.dni) {
      const duplicate = await this.prisma.user.findFirst({
        where: {
          NOT: { id },
          OR: [
            ...(dto.email ? [{ email: dto.email }] : []),
            ...(dto.dni ? [{ dni: dto.dni }] : []),
          ],
        },
      });
      if (duplicate) throw new ConflictException('Email o CI ya registrados');
    }

    const password = dto.password
      ? await bcrypt.hash(dto.password, 12)
      : undefined;

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        email: dto.email,
        dni: dto.dni,
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone,
        role: dto.role,
        ...(password
          ? { password, mustChangePassword: true }
          : {}),
        profile: {
          upsert: {
            create: {
              title: dto.title,
              licenseNumber: dto.licenseNumber,
              biography: dto.biography,
            },
            update: {
              title: dto.title,
              licenseNumber: dto.licenseNumber,
              biography: dto.biography,
            },
          },
        },
      },
      include: { profile: true },
    });

    if (dto.specialtyIds) {
      await this.setSpecialties(clinicId, actor, id, dto.specialtyIds);
    }

    const { password: _, ...safe } = updated;
    await this.audit.log({
      userId: actor.id,
      action: 'UPDATE',
      entity: 'User',
      entityId: id,
      oldData: target,
      newData: safe,
    });
    return { success: true, data: safe };
  }

  async deactivate(clinicId: string, actor: AuthUser, id: string) {
    if (id === actor.id) {
      throw new BadRequestException('No puedes desactivar tu propia cuenta');
    }
    const existing = await this.findOne(clinicId, id);
    this.assertCanManageTarget(actor, existing.data.role);
    if (existing.data.role === Role.SUPER_ADMIN) {
      await this.ensureSuperAdminRemains(clinicId, id);
    }
    await this.prisma.user.update({
      where: { id },
      data: { isActive: false, deletedAt: new Date() },
    });
    await this.audit.log({
      userId: actor.id,
      action: 'DEACTIVATE',
      entity: 'User',
      entityId: id,
      oldData: existing.data,
    });
    return { success: true, message: 'Usuario desactivado' };
  }

  async activate(clinicId: string, actor: AuthUser, id: string) {
    const existing = await this.findOne(clinicId, id);
    this.assertCanManageTarget(actor, existing.data.role);
    const updated = await this.prisma.user.update({
      where: { id, clinicId },
      data: { isActive: true, deletedAt: null },
    });
    await this.audit.log({
      userId: actor.id,
      action: 'UPDATE',
      entity: 'User',
      entityId: id,
      newData: { isActive: true },
    });
    return { success: true, data: { id: updated.id, isActive: updated.isActive } };
  }

  async setSpecialties(
    clinicId: string,
    actor: AuthUser,
    userId: string,
    specialtyIds: string[],
  ) {
    const user = await this.findOne(clinicId, userId);
    this.assertCanManageTarget(actor, user.data.role);
    await this.prisma.doctorSpecialty.deleteMany({ where: { doctorId: userId } });
    if (specialtyIds.length) {
      await this.prisma.doctorSpecialty.createMany({
        data: specialtyIds.map((sid) => ({ doctorId: userId, specialtyId: sid })),
      });
    }
    await this.audit.log({
      userId: actor.id,
      action: 'UPDATE',
      entity: 'User.specialties',
      entityId: userId,
      oldData: user.data.doctorSpecialties,
      newData: { specialtyIds },
    });
    return { success: true, data: { specialtyIds } };
  }

  async setSchedules(
    clinicId: string,
    actor: AuthUser,
    userId: string,
    schedules: DoctorScheduleDto[],
  ) {
    const user = await this.findOne(clinicId, userId);
    this.assertCanManageTarget(actor, user.data.role);
    await this.prisma.doctorSchedule.deleteMany({ where: { doctorId: userId } });
    if (schedules.length) {
      await this.prisma.doctorSchedule.createMany({
        data: schedules.map((s) => ({
          doctorId: userId,
          dayOfWeek: s.dayOfWeek,
          startTime: s.startTime,
          endTime: s.endTime,
          slotMinutes: s.slotMinutes ?? 30,
        })),
      });
    }
    await this.audit.log({
      userId: actor.id,
      action: 'UPDATE',
      entity: 'User.schedules',
      entityId: userId,
      newData: { schedules },
    });
    return { success: true, data: { count: schedules.length } };
  }
}
