import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import type { Role } from '@poli-erp/database';
import { PrismaService } from '../../../shared/prisma/prisma.service';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  clinicId: string;
}

const PERMISSION_CACHE_TTL_MS = 60_000;

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly permissionCache = new Map<
    string,
    { permissions: string[]; expiresAt: number }
  >();

  constructor(
    config: ConfigService,
    private prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        role: true,
        clinicId: true,
        firstName: true,
        lastName: true,
        isActive: true,
        deletedAt: true,
        mustChangePassword: true,
      },
    });

    if (!user || !user.isActive || user.deletedAt) {
      throw new UnauthorizedException('Usuario inactivo o eliminado');
    }

    const permissions = await this.getPermissionsForRole(user.role);

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      clinicId: user.clinicId,
      firstName: user.firstName,
      lastName: user.lastName,
      permissions,
      mustChangePassword: user.mustChangePassword,
    };
  }

  /** Invalida la caché cuando cambian los permisos de un rol. */
  clearPermissionCache(role?: string) {
    if (role) this.permissionCache.delete(role);
    else this.permissionCache.clear();
  }

  private async getPermissionsForRole(role: Role): Promise<string[]> {
    const cached = this.permissionCache.get(role);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.permissions;
    }

    const rolePermissions = await this.prisma.rolePermission.findMany({
      where: { role },
      include: { permission: { select: { code: true } } },
    });

    const permissions = rolePermissions.map((rp) => rp.permission.code);
    this.permissionCache.set(role, {
      permissions,
      expiresAt: Date.now() + PERMISSION_CACHE_TTL_MS,
    });

    return permissions;
  }
}
