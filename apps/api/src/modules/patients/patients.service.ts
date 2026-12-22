import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import {
  buildExcelWorkbook,
  excelDate,
  excelDateTime,
} from '../../shared/excel/excel-export';
import { CreatePatientDto, UpdatePatientDto } from './dto/patient.dto';
import { PaginationQueryDto } from '../../shared/dto/pagination.dto';
import type { AuthUser } from '../../shared/decorators/current-user.decorator';

const SORTABLE_FIELDS = ['lastName', 'firstName', 'dni', 'createdAt'] as const;
type SortableField = (typeof SORTABLE_FIELDS)[number];

const GENDER_LABELS: Record<string, string> = {
  MALE: 'Masculino',
  FEMALE: 'Femenino',
  OTHER: 'Otro',
};

const MARITAL_STATUS_LABELS: Record<string, string> = {
  SINGLE: 'Soltero/a',
  MARRIED: 'Casado/a',
  DIVORCED: 'Divorciado/a',
  WIDOWED: 'Viudo/a',
};

function resolveOrderBy(query: PaginationQueryDto): Prisma.PatientOrderByWithRelationInput {
  const requested = query.sortBy as SortableField | undefined;
  const field = requested && SORTABLE_FIELDS.includes(requested) ? requested : 'lastName';
  return { [field]: query.sortOrder ?? 'asc' };
}

@Injectable()
export class PatientsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async findAll(clinicId: string, query: PaginationQueryDto, user?: AuthUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where = {
      clinicId,
      isActive: true,
      ...(user?.role === 'DOCTOR' && {
        appointments: { some: { doctorId: user.id } },
      }),
      ...(query.search && {
        OR: [
          { dni: { contains: query.search, mode: 'insensitive' as const } },
          { firstName: { contains: query.search, mode: 'insensitive' as const } },
          { lastName: { contains: query.search, mode: 'insensitive' as const } },
          { phone: { contains: query.search } },
          { email: { contains: query.search, mode: 'insensitive' as const } },
        ],
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.patient.findMany({
        where,
        skip,
        take: limit,
        orderBy: resolveOrderBy(query),
      }),
      this.prisma.patient.count({ where }),
    ]);

    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async search(clinicId: string, q: string, user?: AuthUser) {
    if (!q?.trim()) return { success: true, data: [] };
    const data = await this.prisma.patient.findMany({
      where: {
        clinicId,
        isActive: true,
        ...(user?.role === 'DOCTOR' && {
          appointments: { some: { doctorId: user.id } },
        }),
        OR: [
          { dni: { contains: q, mode: 'insensitive' } },
          { firstName: { contains: q, mode: 'insensitive' } },
          { lastName: { contains: q, mode: 'insensitive' } },
          { phone: { contains: q } },
        ],
      },
      take: 10,
      orderBy: { lastName: 'asc' },
    });
    return { success: true, data };
  }

  async findOne(clinicId: string, id: string, user?: AuthUser) {
    const patient = await this.prisma.patient.findFirst({
      where: {
        id,
        clinicId,
        ...(user?.role === 'DOCTOR' && {
          appointments: { some: { doctorId: user.id } },
        }),
      },
      include: {
        notificationPreferences: true,
        patientInsurances: { include: { insuranceProvider: true } },
      },
    });
    if (!patient) throw new NotFoundException('Paciente no encontrado');
    return { success: true, data: patient };
  }

  async create(clinicId: string, actorId: string, dto: CreatePatientDto) {
    const existing = await this.prisma.patient.findFirst({
      where: { clinicId, dni: dto.dni },
    });
    if (existing) {
      throw new ConflictException(`Ya existe un paciente con CI ${dto.dni}`);
    }
    const patient = await this.prisma.patient.create({
      data: {
        clinicId,
        ...dto,
        birthDate: new Date(dto.birthDate),
        notificationPreferences: { create: {} },
      },
    });
    await this.audit.log({
      userId: actorId,
      action: 'CREATE',
      entity: 'Patient',
      entityId: patient.id,
      newData: patient,
    });
    return { success: true, data: patient };
  }

  async update(
    clinicId: string,
    actorId: string,
    id: string,
    dto: UpdatePatientDto,
  ) {
    const existing = await this.findOne(clinicId, id);
    if (dto.dni && dto.dni.trim() !== existing.data.dni) {
      const duplicate = await this.prisma.patient.findFirst({
        where: {
          clinicId,
          dni: dto.dni.trim(),
          NOT: { id },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException(`Ya existe un paciente con CI ${dto.dni.trim()}`);
      }
    }
    const updated = await this.prisma.patient.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.dni && { dni: dto.dni.trim() }),
        ...(dto.birthDate && { birthDate: new Date(dto.birthDate) }),
      },
    });
    await this.audit.log({
      userId: actorId,
      action: 'UPDATE',
      entity: 'Patient',
      entityId: id,
      oldData: existing.data,
      newData: updated,
    });
    return { success: true, data: updated };
  }

  async deactivate(clinicId: string, actorId: string, id: string) {
    const existing = await this.findOne(clinicId, id);
    await this.prisma.patient.update({
      where: { id },
      data: { isActive: false, deletedAt: new Date() },
    });
    await this.audit.log({
      userId: actorId,
      action: 'DEACTIVATE',
      entity: 'Patient',
      entityId: id,
      oldData: existing.data,
    });
    return { success: true, message: 'Paciente desactivado' };
  }

  async medicalRecords(clinicId: string, patientId: string, user?: AuthUser) {
    await this.findOne(clinicId, patientId, user);
    const data = await this.prisma.medicalRecord.findMany({
      where: { patientId, isActive: true },
      include: {
        doctor: { select: { id: true, firstName: true, lastName: true } },
        diagnoses: { include: { cie10Code: true } },
      },
      orderBy: { visitDate: 'desc' },
    });
    return { success: true, data };
  }

  async appointments(clinicId: string, patientId: string, user?: AuthUser) {
    await this.findOne(clinicId, patientId, user);
    const data = await this.prisma.appointment.findMany({
      where: {
        patientId,
        clinicId,
        ...(user?.role === 'DOCTOR' && { doctorId: user.id }),
      },
      include: {
        doctor: { select: { firstName: true, lastName: true } },
        specialty: true,
      },
      orderBy: { dateTime: 'desc' },
    });
    return { success: true, data };
  }

  async billing(clinicId: string, patientId: string, user?: AuthUser) {
    await this.findOne(clinicId, patientId, user);
    const data = await this.prisma.billing.findMany({
      where: { patientId, clinicId },
      include: { items: true, payments: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data };
  }

  async exportPatients(clinicId: string, actorId: string) {
    const patients = await this.prisma.patient.findMany({
      where: { clinicId },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });

    const columns = [
      { header: 'ID', width: 38 },
      { header: 'CI', width: 16 },
      { header: 'Nombres', width: 24 },
      { header: 'Apellidos', width: 24 },
      { header: 'Fecha de nacimiento', width: 16 },
      { header: 'Género', width: 14 },
      { header: 'Estado civil', width: 16 },
      { header: 'Nacionalidad', width: 16 },
      { header: 'Ocupación', width: 20 },
      { header: 'Teléfono', width: 16 },
      { header: 'Teléfono 2', width: 16 },
      { header: 'Correo electrónico', width: 28 },
      { header: 'Dirección', width: 32 },
      { header: 'Ciudad', width: 18 },
      { header: 'Provincia', width: 18 },
      { header: 'Código postal', width: 12 },
      { header: 'Contacto de emergencia', width: 24 },
      { header: 'Teléfono de emergencia', width: 18 },
      { header: 'Relación de emergencia', width: 18 },
      { header: 'Grupo sanguíneo', width: 14 },
      { header: 'Alergias', width: 30 },
      { header: 'Enfermedades crónicas', width: 30 },
      { header: 'Notas', width: 30 },
      { header: 'Activo', width: 10 },
      { header: 'Registrado', width: 14 },
      { header: 'Actualizado', width: 18 },
    ];

    const rows = patients.map((patient) => [
      patient.id,
      patient.dni,
      patient.firstName,
      patient.lastName,
      excelDate(patient.birthDate),
      GENDER_LABELS[patient.gender] ?? patient.gender,
      patient.maritalStatus
        ? MARITAL_STATUS_LABELS[patient.maritalStatus] ?? patient.maritalStatus
        : '',
      patient.nationality ?? '',
      patient.occupation ?? '',
      patient.phone,
      patient.phone2 ?? '',
      patient.email ?? '',
      patient.address ?? '',
      patient.city ?? '',
      patient.province ?? '',
      patient.postalCode ?? '',
      patient.emergencyContactName ?? '',
      patient.emergencyContactPhone ?? '',
      patient.emergencyContactRelation ?? '',
      patient.bloodType ?? '',
      patient.allergies ?? '',
      patient.chronicDiseases ?? '',
      patient.notes ?? '',
      patient.isActive ? 'Sí' : 'No',
      excelDate(patient.createdAt),
      excelDateTime(patient.updatedAt),
    ]);

    const buffer = await buildExcelWorkbook([
      { name: 'Pacientes', columns, rows },
    ]);

    await this.audit.log({
      userId: actorId,
      action: 'EXPORT',
      entity: 'Patient',
      entityId: clinicId,
      newData: { format: 'xlsx', count: patients.length },
    });

    const stamp = new Date().toISOString().slice(0, 10);
    return {
      buffer,
      filename: `pacientes-${stamp}.xlsx`,
    };
  }

  async timeline(clinicId: string, patientId: string, user?: AuthUser) {
    await this.findOne(clinicId, patientId, user);
    const includeBilling = ['SUPER_ADMIN', 'ADMIN', 'RECEPTION', 'ACCOUNTING'].includes(
      user?.role ?? '',
    );

    const [appointments, records, billings] = await Promise.all([
      this.prisma.appointment.findMany({
        where: {
          patientId,
          clinicId,
          ...(user?.role === 'DOCTOR' && { doctorId: user.id }),
        },
        select: {
          id: true,
          dateTime: true,
          status: true,
          doctor: { select: { firstName: true, lastName: true } },
          specialty: { select: { name: true } },
        },
        orderBy: { dateTime: 'desc' },
        take: 50,
      }),
      this.prisma.medicalRecord.findMany({
        where: { patientId, isActive: true },
        select: {
          id: true,
          visitDate: true,
          reason: true,
          doctor: { select: { firstName: true, lastName: true } },
        },
        orderBy: { visitDate: 'desc' },
        take: 50,
      }),
      includeBilling
        ? this.prisma.billing.findMany({
            where: { patientId, clinicId },
            select: {
              id: true,
              invoiceNumber: true,
              total: true,
              status: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 50,
          })
        : Promise.resolve([]),
    ]);

    return {
      success: true,
      data: {
        appointments,
        medicalRecords: records,
        billings,
      },
    };
  }
}
