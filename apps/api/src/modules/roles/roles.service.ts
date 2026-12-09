import { BadRequestException, Injectable } from '@nestjs/common';
import { Role } from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';

@Injectable()
export class RolesService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private jwtStrategy: JwtStrategy,
  ) {}

  async findAll() {
    const [rolePermissions, counts] = await Promise.all([
      this.prisma.rolePermission.findMany({
        include: { permission: { select: { code: true } } },
      }),
      this.prisma.user.groupBy({
        by: ['role'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
    ]);

    const permissionsByRole = new Map<string, string[]>();
    for (const rp of rolePermissions) {
      const list = permissionsByRole.get(rp.role) ?? [];
      list.push(rp.permission.code);
      permissionsByRole.set(rp.role, list);
    }

    const countByRole = new Map<string, number>();
    for (const row of counts) {
      countByRole.set(row.role, row._count._all);
    }

    const data = Object.values(Role).map((role) => ({
      role,
      userCount: countByRole.get(role) ?? 0,
      permissions: (permissionsByRole.get(role) ?? []).sort(),
    }));

    return { success: true, data };
  }

  async getPermissions() {
    const data = await this.prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
      select: {
        id: true,
        code: true,
        module: true,
        action: true,
        description: true,
      },
    });
    return { success: true, data };
  }

  async setPermissions(role: Role, permissionCodes: string[], actorId: string) {
    if (role === Role.SUPER_ADMIN) {
      throw new BadRequestException(
        'El rol Super Admin siempre conserva todos los permisos',
      );
    }

    const codes = [...new Set(permissionCodes)];
    const permissions = await this.prisma.permission.findMany({
      where: { code: { in: codes } },
      select: { id: true, code: true },
    });

    const found = new Set(permissions.map((permission) => permission.code));
    const missing = codes.filter((code) => !found.has(code));
    if (missing.length) {
      throw new BadRequestException(
        `Permisos inexistentes: ${missing.join(', ')}`,
      );
    }

    const before = await this.prisma.rolePermission.findMany({
      where: { role },
      include: { permission: { select: { code: true } } },
    });

    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { role } }),
      ...(permissions.length
        ? [
            this.prisma.rolePermission.createMany({
              data: permissions.map((permission) => ({
                role,
                permissionId: permission.id,
              })),
            }),
          ]
        : []),
    ]);

    this.jwtStrategy.clearPermissionCache(role);

    await this.audit.log({
      userId: actorId,
      action: 'UPDATE',
      entity: 'RolePermissions',
      entityId: role,
      oldData: before.map((item) => item.permission.code).sort(),
      newData: permissions.map((permission) => permission.code).sort(),
    });

    return {
      success: true,
      data: {
        role,
        permissionCodes: permissions.map((permission) => permission.code).sort(),
      },
    };
  }
}
