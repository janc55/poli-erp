import { Test, type TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';

const mockUser = {
  id: 'user-1',
  clinicId: 'clinic-1',
  email: 'admin@unior.local',
  password: bcrypt.hashSync('Admin123!', 10),
  firstName: 'Admin',
  lastName: 'Test',
  dni: '00000000001',
  phone: '809-555-0101',
  role: 'SUPER_ADMIN',
  isActive: true,
  mustChangePassword: false,
  deletedAt: null,
  lastLogin: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  profile: null,
};

type MockPrisma = {
  user: {
    findUnique: jest.Mock;
    update: jest.Mock;
  };
  refreshToken: {
    create: jest.Mock;
    findUnique: jest.Mock;
    deleteMany: jest.Mock;
  };
  passwordResetToken: {
    create: jest.Mock;
    findUnique: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
  $transaction: jest.Mock;
};

const mockPrisma = {
  user: {
    findUnique: jest.fn().mockResolvedValue(mockUser),
    update: jest.fn().mockResolvedValue({ ...mockUser, lastLogin: new Date() }),
  },
  refreshToken: {
    create: jest.fn().mockResolvedValue({}),
    findUnique: jest.fn(),
    deleteMany: jest.fn(),
  },
  passwordResetToken: {
    create: jest.fn().mockResolvedValue({}),
    findUnique: jest.fn(),
    update: jest.fn().mockResolvedValue({}),
    updateMany: jest.fn().mockResolvedValue({ count: 0 }),
  },
  $transaction: jest.fn(),
} as unknown as MockPrisma;

mockPrisma.$transaction.mockImplementation(
  async (callback: (tx: MockPrisma) => unknown) => callback(mockPrisma),
);

const mockJwt = {
  sign: jest.fn().mockReturnValue('mocked-jwt-token'),
};

const mockConfig = {
  get: jest.fn((k: string, d?: string) => {
    if (k === 'JWT_SECRET') return 'test-secret';
    if (k === 'JWT_EXPIRES_IN') return d ?? '15m';
    return d;
  }),
  getOrThrow: jest.fn((k: string) => {
    if (k === 'JWT_SECRET') return 'test-secret';
    throw new Error(`Missing ${k}`);
  }),
};

const mockAudit = {
  log: jest.fn().mockResolvedValue(undefined),
};

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    process.env.NOTIFICATIONS_DRY_RUN = 'true';
    delete process.env.RESEND_API_KEY;
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwt },
        { provide: ConfigService, useValue: mockConfig },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('login', () => {
    it('returns accessToken and refreshToken for valid credentials', async () => {
      const result = await service.login({
        email: 'admin@unior.local',
        password: 'Admin123!',
      });

      expect(result.accessToken).toBe('mocked-jwt-token');
      expect(result.refreshToken).toBeDefined();
      expect(result.user.email).toBe('admin@unior.local');
      expect(result.user.role).toBe('SUPER_ADMIN');
      expect(mockJwt.sign).toHaveBeenCalled();
      expect(mockPrisma.refreshToken.create).toHaveBeenCalled();
    });

    it('throws UnauthorizedException for wrong password', async () => {
      await expect(
        service.login({ email: 'admin@unior.local', password: 'WRONG' }),
      ).rejects.toThrow();
    });

    it('throws UnauthorizedException for unknown email', async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.login({ email: 'nobody@example.com', password: 'Admin123!' }),
      ).rejects.toThrow();
    });
  });

  describe('me', () => {
    it('returns user by id', async () => {
      const result = await service.me('user-1');
      expect(result.id).toBe('user-1');
    });

    it('throws if user not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(service.me('missing')).rejects.toThrow();
    });
  });

  describe('forgotPassword', () => {
    it('crea un token hasheado e invalida los anteriores', async () => {
      const result = await service.forgotPassword('admin@unior.local');

      expect(result.debugToken).toBeDefined();
      expect(result.debugToken).toHaveLength(64);
      expect(mockPrisma.passwordResetToken.updateMany).toHaveBeenCalledWith({
        where: { userId: mockUser.id, usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
      expect(mockPrisma.passwordResetToken.create).toHaveBeenCalledWith({
        data: {
          userId: mockUser.id,
          tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
          expiresAt: expect.any(Date),
        },
      });
      expect(mockAudit.log).toHaveBeenCalled();
    });

    it('no revela si el email no existe', async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(null);
      const result = await service.forgotPassword('nobody@example.com');

      expect(result.debugToken).toBeUndefined();
      expect(mockPrisma.passwordResetToken.create).not.toHaveBeenCalled();
    });
  });

  describe('changePassword', () => {
    it('actualiza la contraseña, limpia el cambio obligatorio y revoca sesiones', async () => {
      const result = await service.changePassword('user-1', {
        currentPassword: 'Admin123!',
        newPassword: 'NuevaClave123!',
      });
      expect(result.message).toContain('actualizada');
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { password: expect.any(String), mustChangePassword: false },
      });
      expect(mockPrisma.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
      });
      expect(mockAudit.log).toHaveBeenCalled();
    });

    it('rechaza si la nueva contraseña es igual a la actual', async () => {
      await expect(
        service.changePassword('user-1', {
          currentPassword: 'Admin123!',
          newPassword: 'Admin123!',
        }),
      ).rejects.toThrow();
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    const tokenRecord = {
      id: 'reset-1',
      userId: mockUser.id,
      tokenHash: 'hashed-token',
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: mockUser,
    };

    it('actualiza la contraseña, consume el token y revoca sesiones', async () => {
      mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce(tokenRecord);

      const result = await service.resetPassword({
        token: 'plain-token',
        newPassword: 'NuevaClave123!',
      });

      expect(result.message).toContain('Contraseña actualizada');
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { password: expect.any(String), mustChangePassword: false },
      });
      expect(mockPrisma.passwordResetToken.update).toHaveBeenCalledWith({
        where: { id: 'reset-1' },
        data: { usedAt: expect.any(Date) },
      });
      expect(mockPrisma.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: mockUser.id },
      });
      expect(mockAudit.log).toHaveBeenCalled();
    });

    it('rechaza tokens inexistentes o expirados', async () => {
      mockPrisma.passwordResetToken.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.resetPassword({ token: 'bad-token', newPassword: 'NuevaClave123!' }),
      ).rejects.toThrow();
    });
  });
});
