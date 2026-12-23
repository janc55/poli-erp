import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
  ROLES_KEY,
} from '../decorators/auth.decorators';
import type { AuthUser } from '../decorators/current-user.decorator';
import {
  JwtAuthGuard,
  PasswordChangeGuard,
  PermissionsGuard,
  RolesGuard,
} from './auth.guards';

type Metadata = {
  isPublic?: boolean;
  roles?: string[];
  permissions?: string[];
};

function reflectorFor(metadata: Metadata): Reflector {
  return {
    getAllAndOverride: jest.fn((key: string) => {
      if (key === IS_PUBLIC_KEY) return metadata.isPublic;
      if (key === ROLES_KEY) return metadata.roles;
      if (key === PERMISSIONS_KEY) return metadata.permissions;
      return undefined;
    }),
  } as unknown as Reflector;
}

function contextFor(user?: AuthUser): ExecutionContext {
  return {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

const receptionUser: AuthUser = {
  id: 'user-1',
  email: 'reception@unior.test',
  role: 'RECEPTION',
  clinicId: 'clinic-1',
  permissions: ['patients:read'],
};

const superAdminUser: AuthUser = {
  ...receptionUser,
  id: 'user-root',
  role: 'SUPER_ADMIN',
  permissions: [],
};

describe('PermissionsGuard', () => {
  it('permite endpoints públicos', () => {
    const guard = new PermissionsGuard(
      reflectorFor({ isPublic: true, permissions: ['users:write'] }),
    );

    expect(guard.canActivate(contextFor())).toBe(true);
  });

  it('permite cuando el usuario tiene todos los permisos', () => {
    const guard = new PermissionsGuard(
      reflectorFor({ permissions: ['patients:read'] }),
    );

    expect(guard.canActivate(contextFor(receptionUser))).toBe(true);
  });

  it('rechaza cuando falta un permiso', () => {
    const guard = new PermissionsGuard(
      reflectorFor({ permissions: ['users:write'] }),
    );

    expect(() => guard.canActivate(contextFor(receptionUser))).toThrow(
      ForbiddenException,
    );
  });

  it('da acceso transversal a SUPER_ADMIN', () => {
    const guard = new PermissionsGuard(
      reflectorFor({ permissions: ['users:write'] }),
    );

    expect(guard.canActivate(contextFor(superAdminUser))).toBe(true);
  });
});

describe('RolesGuard', () => {
  it('permite endpoints públicos', () => {
    const guard = new RolesGuard(
      reflectorFor({ isPublic: true, roles: ['ADMIN'] }),
    );

    expect(guard.canActivate(contextFor())).toBe(true);
  });

  it('permite cuando el rol coincide', () => {
    const guard = new RolesGuard(reflectorFor({ roles: ['RECEPTION'] }));

    expect(guard.canActivate(contextFor(receptionUser))).toBe(true);
  });

  it('rechaza cuando el rol no coincide', () => {
    const guard = new RolesGuard(reflectorFor({ roles: ['ADMIN'] }));

    expect(() => guard.canActivate(contextFor(receptionUser))).toThrow(
      ForbiddenException,
    );
  });

  it('da acceso transversal a SUPER_ADMIN', () => {
    const guard = new RolesGuard(reflectorFor({ roles: ['ADMIN'] }));

    expect(guard.canActivate(contextFor(superAdminUser))).toBe(true);
  });
});

describe('PasswordChangeGuard', () => {
  it('bloquea endpoints protegidos mientras haya cambio pendiente', () => {
    const guard = new PasswordChangeGuard(
      reflectorFor({ permissions: ['patients:read'] }),
    );
    const context = {
      getHandler: () => function handler() {},
      getClass: () => class Controller {},
      switchToHttp: () => ({
        getRequest: () => ({
          user: { ...receptionUser, mustChangePassword: true },
          method: 'GET',
          path: '/api/patients',
        }),
      }),
    } as unknown as ExecutionContext;
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('permite cambiar la contraseña aunque el cambio esté pendiente', () => {
    const guard = new PasswordChangeGuard(reflectorFor({}));
    const context = {
      getHandler: () => function handler() {},
      getClass: () => class Controller {},
      switchToHttp: () => ({
        getRequest: () => ({
          user: { ...receptionUser, mustChangePassword: true },
          method: 'POST',
          path: '/api/auth/change-password',
        }),
      }),
    } as unknown as ExecutionContext;
    expect(guard.canActivate(context)).toBe(true);
  });
});

describe('JwtAuthGuard', () => {
  it('permite endpoints públicos sin token', () => {
    const guard = new JwtAuthGuard(reflectorFor({ isPublic: true }));

    expect(guard.canActivate(contextFor())).toBe(true);
  });
});
