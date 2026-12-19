import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';

export interface PublicClinic {
  id: string;
  name: string;
  code: string;
  timezone: string;
}

export async function resolvePublicClinic(
  prisma: PrismaService,
): Promise<PublicClinic> {
  const configuredCode = process.env.PUBLIC_CLINIC_CODE?.trim();
  const clinic = await prisma.clinic.findFirst({
    where: configuredCode
      ? { code: configuredCode, isActive: true }
      : { isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, code: true, timezone: true },
  });
  if (!clinic) {
    throw new NotFoundException('No hay una sede pública configurada');
  }
  return clinic;
}
