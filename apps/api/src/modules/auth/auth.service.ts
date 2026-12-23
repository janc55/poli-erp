import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import {
  buildPasswordResetCtaUrl,
  buildPasswordResetEmail,
} from '../../shared/mail/email-layout';
import { sendTransactionalEmail } from '../../shared/mail/email-sender';
import { ChangePasswordDto, ResetPasswordDto } from './dto/login.dto';

const GENERIC_FORGOT_MESSAGE =
  'Si el email existe, recibirás instrucciones para restablecer tu contraseña.';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger('Auth');

  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
    private audit: AuditService,
  ) {}

  async login(dto: { email: string; password: string }) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { profile: true },
    });

    if (!user || !user.isActive || user.deletedAt) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const valid = await bcrypt.compare(dto.password, user.password);
    if (!valid) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      clinicId: user.clinicId,
    };

    const accessToken = this.jwt.sign(payload, {
      secret: this.config.getOrThrow<string>('JWT_SECRET'),
      expiresIn: this.config.get('JWT_EXPIRES_IN', '15m'),
    });

    const refreshToken = randomBytes(64).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.prisma.refreshToken.create({
      data: { userId: user.id, token: refreshToken, expiresAt },
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        clinicId: user.clinicId,
        mustChangePassword: user.mustChangePassword,
      },
    };
  }

  async refresh(refreshToken: string) {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });

    if (
      !stored ||
      stored.expiresAt < new Date() ||
      !stored.user.isActive ||
      stored.user.deletedAt
    ) {
      throw new UnauthorizedException('Refresh token inválido');
    }

    const payload = {
      sub: stored.user.id,
      email: stored.user.email,
      role: stored.user.role,
      clinicId: stored.user.clinicId,
    };

    const accessToken = this.jwt.sign(payload, {
      secret: this.config.getOrThrow<string>('JWT_SECRET'),
      expiresIn: this.config.get('JWT_EXPIRES_IN', '15m'),
    });

    return { accessToken };
  }

  async logout(refreshToken: string) {
    await this.prisma.refreshToken.deleteMany({
      where: { token: refreshToken },
    });
    return { message: 'Sesión cerrada' };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        clinicId: true,
        phone: true,
        dni: true,
        mustChangePassword: true,
        profile: true,
      },
    });

    if (!user) throw new UnauthorizedException();
    return user;
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();

    const ok = await bcrypt.compare(dto.currentPassword, user.password);
    if (!ok) throw new UnauthorizedException('Contraseña actual incorrecta');
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        'La nueva contraseña debe ser diferente a la actual',
      );
    }

    const hash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hash, mustChangePassword: false },
    });

    await this.prisma.refreshToken.deleteMany({ where: { userId } });
    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'User',
      entityId: userId,
      newData: { event: 'PASSWORD_CHANGED' },
    });
    return { message: 'Contraseña actualizada. Sesiones cerradas.' };
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || !user.isActive || user.deletedAt) {
      return { message: GENERIC_FORGOT_MESSAGE };
    }

    const token = randomBytes(32).toString('hex');
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      // Un usuario solo puede tener un token vigente a la vez.
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });

      await tx.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt },
      });

      await this.audit.log(
        {
          userId: user.id,
          action: 'OTHER',
          entity: 'User',
          entityId: user.id,
          newData: { event: 'PASSWORD_RESET_REQUESTED' },
        },
        tx,
      );
    });

    const webUrl =
      this.config.get<string>('WEB_URL') ??
      process.env.WEB_URL ??
      this.config.get<string>('NEXT_PUBLIC_ERP_URL') ??
      process.env.NEXT_PUBLIC_ERP_URL ??
      'http://localhost:3000';
    const resetUrl = buildPasswordResetCtaUrl(webUrl, token);
    const resetEmail = buildPasswordResetEmail({
      firstName: user.firstName,
      resetUrl,
      expiresMinutes: 60,
    });

    try {
      const delivery = await sendTransactionalEmail({
        to: user.email,
        subject: resetEmail.subject,
        html: resetEmail.html,
        text: resetEmail.text,
      });
      if (
        delivery.provider === 'dry-run' &&
        this.config.get('NODE_ENV') !== 'production'
      ) {
        this.logger.log(`Enlace de recuperación (dry-run): ${resetUrl}`);
      }
    } catch (error) {
      // No revelamos si el envío falló para no filtrar existencia de cuentas.
      this.logger.error(
        `No se pudo enviar el correo de recuperación a ${user.email}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    return {
      message: GENERIC_FORGOT_MESSAGE,
      ...(this.config.get('NODE_ENV') !== 'production' && {
        debugToken: token,
      }),
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = hashToken(dto.token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (
      !record ||
      record.usedAt ||
      record.expiresAt <= new Date() ||
      !record.user.isActive ||
      record.user.deletedAt
    ) {
      throw new BadRequestException('Token inválido o expirado');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: record.userId },
        data: { password: passwordHash, mustChangePassword: false },
      });

      await tx.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: now },
      });

      // Cualquier otro token pendiente del usuario queda invalidado.
      await tx.passwordResetToken.updateMany({
        where: {
          userId: record.userId,
          usedAt: null,
          id: { not: record.id },
        },
        data: { usedAt: now },
      });

      // Un cambio de contraseña cierra todas las sesiones existentes.
      await tx.refreshToken.deleteMany({ where: { userId: record.userId } });

      await this.audit.log(
        {
          userId: record.userId,
          action: 'UPDATE',
          entity: 'User',
          entityId: record.userId,
          newData: { event: 'PASSWORD_RESET_COMPLETED' },
        },
        tx,
      );
    });

    return { message: 'Contraseña actualizada. Inicia sesión nuevamente.' };
  }
}
