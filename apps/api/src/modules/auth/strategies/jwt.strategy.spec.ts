import { ConfigService } from '@nestjs/config';
import { Role } from '@poli-erp/database';
import { JwtStrategy } from './jwt.strategy';
import { PrismaService } from '../../../shared/prisma/prisma.service';

const mockUser = {
  id: 'user-1',
  email: 'doctor@unior.local',
  role: Role.DOCTOR,
  clinicId: 'clinic-1',
  firstName: 'Ana',
  lastName: 'Doctor',
  isActive: true,
  deletedAt: null,
};

const mockPrisma = {
  user: {
    findUnique: jest.fn().mockResolvedValue(mockUser),
  },
  rolePermission: {
    findMany: jest.fn().mockResolvedValue([
      { permission: { code: 'patients:read' } },
      { permission: { code: 'medical-records:read' } },
    ]),
  },
};

const mockConfig = {
  getOrThrow: jest.fn().mockReturnValue('test-secret'),
};

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;

  beforeEach(() => {
    strategy = new JwtStrategy(
      mockConfig as unknown as ConfigService,
      mockPrisma as unknown as PrismaService,
    );
    jest.clearAllMocks();
    mockPrisma.user.findUnique.mockResolvedValue(mockUser);
    mockPrisma.rolePermission.findMany.mockResolvedValue([
      { permission: { code: 'patients:read' } },
      { permission: { code: 'medical-records:read' } },
    ]);
  });

  it('carga un select mínimo y los permisos del rol', async () => {
    const result = await strategy.validate({
      sub: 'user-1',
      email: mockUser.email,
      role: mockUser.role,
      clinicId: mockUser.clinicId,
    });

    expect(result.permissions).toEqual([
      'patients:read',
      'medical-records:read',
    ]);
    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          id: true,
          role: true,
          clinicId: true,
          isActive: true,
        }),
      }),
    );
  });

  it('reutiliza la caché de permisos entre requests', async () => {
    const payload = {
      sub: 'user-1',
      email: mockUser.email,
      role: mockUser.role,
      clinicId: mockUser.clinicId,
    };

    await strategy.validate(payload);
    await strategy.validate(payload);

    expect(mockPrisma.rolePermission.findMany).toHaveBeenCalledTimes(1);
  });

  it('permite invalidar la caché', async () => {
    const payload = {
      sub: 'user-1',
      email: mockUser.email,
      role: mockUser.role,
      clinicId: mockUser.clinicId,
    };

    await strategy.validate(payload);
    strategy.clearPermissionCache(Role.DOCTOR);
    await strategy.validate(payload);

    expect(mockPrisma.rolePermission.findMany).toHaveBeenCalledTimes(2);
  });
});
