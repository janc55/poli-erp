import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { UpdateClinicSettingsDto } from './dto/clinic-settings.dto';

@Injectable()
export class ClinicService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async getSettings(clinicId: string) {
    const clinic = await this.prisma.clinic.findUnique({
      where: { id: clinicId },
      select: {
        id: true,
        name: true,
        code: true,
        legalName: true,
        nit: true,
        address: true,
        city: true,
        province: true,
        phone: true,
        email: true,
        currency: true,
        currencySymbol: true,
        locale: true,
        timezone: true,
        nonFiscalFooter: true,
        logoUrl: true,
      },
    });

    if (!clinic) throw new NotFoundException('Clínica no encontrada');
    return { success: true, data: clinic };
  }

  async updateSettings(
    clinicId: string,
    userId: string,
    dto: UpdateClinicSettingsDto,
  ) {
    const existing = await this.getSettings(clinicId);
    const updated = await this.prisma.clinic.update({
      where: { id: clinicId },
      data: dto,
      select: {
        id: true,
        name: true,
        code: true,
        legalName: true,
        nit: true,
        address: true,
        city: true,
        province: true,
        phone: true,
        email: true,
        currency: true,
        currencySymbol: true,
        locale: true,
        timezone: true,
        nonFiscalFooter: true,
        logoUrl: true,
      },
    });

    await this.audit.log({
      userId,
      action: 'UPDATE',
      entity: 'Clinic',
      entityId: clinicId,
      oldData: existing.data,
      newData: updated,
    });

    return { success: true, data: updated };
  }
}
