import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@poli-erp/database';
import {
  IS_PUBLIC_KEY,
  ROLES_KEY,
  PERMISSIONS_KEY,
} from '../decorators/auth.decorators';
import type { AuthUser } from '../decorators/current-user.decorator';

function isPublic(reflector: Reflector, context: ExecutionContext): boolean {
  return (
    reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) ?? false
  );
}

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    if (isPublic(this.reflector, context)) return true;
    return super.canActivate(context);
  }

  handleRequest<TUser = AuthUser>(err: Error | null, user: TUser): TUser {
    if (err || !user) {
      throw err ?? new UnauthorizedException('Token inválido o expirado');
    }
    return user;
  }
}

interface PasswordChangeRequest {
  user?: AuthUser;
  method?: string;
  path?: string;
}

const PASSWORD_CHANGE_ALLOWED = new Set([
  'POST /api/auth/change-password',
  'GET /api/auth/me',
  'POST /api/auth/logout',
]);

/**
 * Si el usuario tiene una contraseña temporal, solo puede consultar su perfil,
 * cambiar la contraseña o cerrar sesión hasta completar el cambio obligatorio.
 */
@Injectable()
export class PasswordChangeGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (isPublic(this.reflector, context)) return true;

    const request = context
      .switchToHttp()
      .getRequest<PasswordChangeRequest>();
    if (!request.user?.mustChangePassword) return true;

    const method = (request.method ?? '').toUpperCase();
    const path = (request.path ?? '').replace(/\/+$/, '');
    if (PASSWORD_CHANGE_ALLOWED.has(`${method} ${path}`)) return true;

    throw new ForbiddenException(
      'Debes cambiar tu contraseña temporal antes de continuar.',
    );
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (isPublic(this.reflector, context)) return true;

    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles?.length) return true;

    const { user } = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    if (!user) throw new ForbiddenException('Sin contexto de usuario');

    // SUPER_ADMIN conserva acceso transversal, incluso si el decorador
    // @Roles(...) no lo enumera explícitamente.
    if (user.role === Role.SUPER_ADMIN) return true;

    if (!requiredRoles.includes(user.role)) {
      throw new ForbiddenException(
        `Acceso restringido a roles: ${requiredRoles.join(', ')}`,
      );
    }
    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (isPublic(this.reflector, context)) return true;

    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required?.length) return true;

    const req = context
      .switchToHttp()
      .getRequest<{ user?: AuthUser & { permissions?: string[] } }>();
    const user = req.user;
    if (!user) throw new ForbiddenException('Sin contexto de usuario');

    // SUPER_ADMIN conserva acceso transversal a todos los módulos.
    if (user.role === Role.SUPER_ADMIN) return true;

    const perms = user.permissions ?? [];
    const ok = required.every((p) => perms.includes(p));
    if (!ok) {
      throw new ForbiddenException(
        `Faltan permisos: ${required.filter((p) => !perms.includes(p)).join(', ')}`,
      );
    }
    return true;
  }
}
