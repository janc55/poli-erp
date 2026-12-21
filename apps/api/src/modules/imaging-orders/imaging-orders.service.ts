import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { basename } from 'path';
import {
  AppointmentStatus,
  DocumentSequenceType,
  ImagingModality,
  ImagingOrderItemStatus,
  ImagingOrderPriority,
  ImagingOrderSource,
  ImagingOrderStatus,
  Prisma,
  ServiceArea,
  ServiceOrderStatus,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';
import { StorageService } from '../../shared/storage/storage.service';
import { ServiceOrdersService } from '../service-orders/service-orders.service';
import { NotificationsService } from '../notifications/notifications.service';
import { InventoryService } from '../inventory/inventory.service';
import { generateServiceCode } from '../service-catalog/service-code';
import type { AuthUser } from '../../shared/decorators/current-user.decorator';
import {
  AcquireImagingItemDto,
  CancelImagingOrderDto,
  CorrectImagingReportDto,
  CreateImagingOrderDto,
  CreateImagingStudyTypeDto,
  DeliverImagingOrderDto,
  ImagingOrderQueryDto,
  ImagingStudySupplyDto,
  SaveImagingReportDto,
  UpdateImagingStudyTypeDto,
  ValidateImagingOrderDto,
} from './dto/imaging-order.dto';
import { generateImagingStudyCode } from './imaging-code';
import {
  buildExcelTemplate,
  cellValue,
  hasColumn,
  normalizeKey,
  parseBoolean,
  parseNonNegativeInteger,
  parseNumber,
  readExcelSheet,
} from '../../shared/excel/excel-import';

const IMAGING_IMPORT_COLUMNS = [
  { header: 'Nombre', width: 38 },
  { header: 'Modalidad', width: 18 },
  { header: 'Categoría', width: 22 },
  { header: 'Región / parte del cuerpo', width: 24 },
  { header: 'Precio (Bs)', width: 14 },
  { header: 'Duración (min)', width: 14 },
  { header: 'Tiempo de entrega (horas)', width: 18 },
  { header: 'Requiere orden médica', width: 18 },
  { header: 'Requiere contraste', width: 16 },
  { header: 'Control de embarazo', width: 16 },
  { header: 'Preparación', width: 40 },
  { header: 'Descripción', width: 40 },
];

function parseImagingModality(
  value: string,
  fallbackText = '',
): ImagingModality | undefined {
  const key = normalizeKey(value);
  if (key) {
    const aliases: Record<string, ImagingModality> = {
      x_ray: ImagingModality.X_RAY,
      'x ray': ImagingModality.X_RAY,
      'rayos x': ImagingModality.X_RAY,
      'rayos-x': ImagingModality.X_RAY,
      radiografia: ImagingModality.X_RAY,
      rx: ImagingModality.X_RAY,
      ultrasound: ImagingModality.ULTRASOUND,
      ecografia: ImagingModality.ULTRASOUND,
      ultrasonido: ImagingModality.ULTRASOUND,
      eco: ImagingModality.ULTRASOUND,
      ct: ImagingModality.CT,
      tac: ImagingModality.CT,
      tomografia: ImagingModality.CT,
      'tomografia computarizada': ImagingModality.CT,
      mri: ImagingModality.MRI,
      resonancia: ImagingModality.MRI,
      'resonancia magnetica': ImagingModality.MRI,
      mammography: ImagingModality.MAMMOGRAPHY,
      mamografia: ImagingModality.MAMMOGRAPHY,
      fluoroscopy: ImagingModality.FLUOROSCOPY,
      fluoroscopia: ImagingModality.FLUOROSCOPY,
      other: ImagingModality.OTHER,
      otro: ImagingModality.OTHER,
      otra: ImagingModality.OTHER,
    };
    if (aliases[key]) return aliases[key];
    if (key.includes('tomograf') || key === 'ct' || key === 'tac') {
      return ImagingModality.CT;
    }
    if (key.includes('ecograf') || key.includes('ultrason')) {
      return ImagingModality.ULTRASOUND;
    }
    if (
      key.includes('rayos') ||
      key.includes('radiograf') ||
      key === 'rx'
    ) {
      return ImagingModality.X_RAY;
    }
    if (key.includes('resonancia')) return ImagingModality.MRI;
    if (key.includes('mamograf')) return ImagingModality.MAMMOGRAPHY;
    if (key.includes('fluoroscop')) return ImagingModality.FLUOROSCOPY;
    throw new Error(`Modalidad no reconocida: "${value}"`);
  }
  const text = normalizeKey(fallbackText);
  if (!text) return undefined;
  if (text.includes('tomograf') || /\bct\b/.test(text)) return ImagingModality.CT;
  if (text.includes('ecograf') || text.includes('ultrason')) {
    return ImagingModality.ULTRASOUND;
  }
  if (
    text.includes('rayos') ||
    text.includes('radiograf') ||
    /\brx\b/.test(text)
  ) {
    return ImagingModality.X_RAY;
  }
  if (text.includes('resonancia')) return ImagingModality.MRI;
  if (text.includes('mamograf')) return ImagingModality.MAMMOGRAPHY;
  if (text.includes('fluoroscop')) return ImagingModality.FLUOROSCOPY;
  return ImagingModality.OTHER;
}

const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
];

export const ORDER_INCLUDE = {
  patient: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      dni: true,
      phone: true,
      email: true,
      birthDate: true,
    },
  },
  doctor: { select: { id: true, firstName: true, lastName: true } },
  requestedBy: { select: { id: true, firstName: true, lastName: true } },
  validatedBy: { select: { id: true, firstName: true, lastName: true } },
  cancelledBy: { select: { id: true, firstName: true, lastName: true } },
  deliveredBy: { select: { id: true, firstName: true, lastName: true } },
  serviceOrder: {
    select: {
      id: true,
      orderNumber: true,
      status: true,
      subtotal: true,
      patientPayable: true,
      paidAmount: true,
      balance: true,
    },
  },
  items: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      studyType: {
        include: {
          supplies: {
            include: {
              product: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  unit: true,
                  stock: true,
                  isActive: true,
                },
              },
            },
          },
        },
      },
      performedBy: { select: { id: true, firstName: true, lastName: true } },
      reportedBy: { select: { id: true, firstName: true, lastName: true } },
      validatedBy: { select: { id: true, firstName: true, lastName: true } },
      corrections: {
        orderBy: { createdAt: 'desc' as const },
        include: {
          correctedBy: { select: { id: true, firstName: true, lastName: true } },
        },
      },
      attachments: {
        orderBy: { createdAt: 'desc' as const },
        include: {
          uploadedBy: { select: { id: true, firstName: true, lastName: true } },
        },
      },
    },
  },
} satisfies Prisma.ImagingOrderInclude;

const STUDY_INCLUDE = {
  serviceCatalogItem: {
    select: {
      id: true,
      code: true,
      name: true,
      price: true,
      isActive: true,
      area: true,
    },
  },
  supplies: {
    include: {
      product: {
        select: {
          id: true,
          code: true,
          name: true,
          unit: true,
          stock: true,
          isActive: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.ImagingStudyTypeInclude;

type OrderWithRelations = Prisma.ImagingOrderGetPayload<{
  include: typeof ORDER_INCLUDE;
}>;

type StudyWithRelations = Prisma.ImagingStudyTypeGetPayload<{
  include: typeof STUDY_INCLUDE;
}>;

function decimalToNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function emptyText(value?: string | null) {
  return !value || value.trim().length === 0;
}

function reportSnapshot(item: {
  technique: string | null;
  findings: string | null;
  impression: string | null;
  recommendation: string | null;
  reportNotes: string | null;
  externalStudyUrl: string | null;
}) {
  return {
    technique: item.technique,
    findings: item.findings,
    impression: item.impression,
    recommendation: item.recommendation,
    reportNotes: item.reportNotes,
    externalStudyUrl: item.externalStudyUrl,
  };
}

@Injectable()
export class ImagingOrdersService {
  private readonly logger = new Logger('ImagingOrders');

  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private sequences: DocumentSequenceService,
    private serviceOrders: ServiceOrdersService,
    private notifications: NotificationsService,
    private inventory: InventoryService,
    private config: ConfigService,
    private storage: StorageService,
  ) {}

  async list(clinicId: string, query: ImagingOrderQueryDto, user?: AuthUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const and: Prisma.ImagingOrderWhereInput[] = [{ clinicId }];

    if (user?.role === 'DOCTOR') {
      and.push({
        OR: [
          { doctorId: user.id },
          { patient: { appointments: { some: { doctorId: user.id } } } },
        ],
      });
    }
    if (query.source) and.push({ source: query.source });
    if (query.priority) and.push({ priority: query.priority });
    if (query.modality) {
      and.push({ items: { some: { modality: query.modality } } });
    }
    if (query.patientId) and.push({ patientId: query.patientId });
    if (query.medicalRecordId) {
      and.push({ medicalRecordId: query.medicalRecordId });
    }
    if (query.from || query.to) {
      const range: { gte?: Date; lte?: Date } = {};
      if (query.from) {
        const from = new Date(query.from);
        if (!Number.isNaN(from.getTime())) range.gte = from;
      }
      if (query.to) {
        const to = new Date(query.to);
        if (!Number.isNaN(to.getTime())) range.lte = to;
      }
      if (range.gte || range.lte) and.push({ createdAt: range });
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      and.push({
        OR: [
          { orderNumber: { contains: term, mode: 'insensitive' } },
          { externalDoctorName: { contains: term, mode: 'insensitive' } },
          { externalClinicName: { contains: term, mode: 'insensitive' } },
          { clinicalIndication: { contains: term, mode: 'insensitive' } },
          { patient: { firstName: { contains: term, mode: 'insensitive' } } },
          { patient: { lastName: { contains: term, mode: 'insensitive' } } },
          { patient: { dni: { contains: term, mode: 'insensitive' } } },
          {
            items: {
              some: { studyName: { contains: term, mode: 'insensitive' } },
            },
          },
        ],
      });
    }

    const whereBase: Prisma.ImagingOrderWhereInput = { AND: and };
    const where: Prisma.ImagingOrderWhereInput = {
      ...whereBase,
      ...(query.status && { status: query.status as ImagingOrderStatus }),
    };

    const [data, total, statusRows] = await Promise.all([
      this.prisma.imagingOrder.findMany({
        where,
        include: ORDER_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.imagingOrder.count({ where }),
      this.prisma.imagingOrder.groupBy({
        by: ['status'],
        where: whereBase,
        _count: { _all: true },
      }),
    ]);

    const summary = {
      requested: 0,
      inProgress: 0,
      completed: 0,
      cancelled: 0,
      all: 0,
    };
    for (const row of statusRows) {
      const count = row._count._all;
      summary.all += count;
      if (row.status === ImagingOrderStatus.REQUESTED) summary.requested = count;
      if (row.status === ImagingOrderStatus.IN_PROGRESS) summary.inProgress = count;
      if (row.status === ImagingOrderStatus.COMPLETED) summary.completed = count;
      if (row.status === ImagingOrderStatus.CANCELLED) summary.cancelled = count;
    }

    return {
      success: true,
      data: data.map((order) => this.sanitizeOrder(order, user)),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      summary,
    };
  }

  async pending(clinicId: string, user?: AuthUser) {
    const doctorWhere: Prisma.ImagingOrderWhereInput =
      user?.role === 'DOCTOR'
        ? {
            OR: [
              { doctorId: user.id },
              { patient: { appointments: { some: { doctorId: user.id } } } },
            ],
          }
        : {};
    const data = await this.prisma.imagingOrder.findMany({
      where: {
        clinicId,
        status: {
          in: [ImagingOrderStatus.REQUESTED, ImagingOrderStatus.IN_PROGRESS],
        },
        ...doctorWhere,
      },
      include: ORDER_INCLUDE,
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
    return {
      success: true,
      data: data.map((order) => this.sanitizeOrder(order, user)),
    };
  }

  async findOne(clinicId: string, id: string, user?: AuthUser) {
    const order = await this.loadOrder(clinicId, id);
    await this.assertDoctorOrderAccess(clinicId, order, user);
    return { success: true, data: this.sanitizeOrder(order, user) };
  }

  private async loadOrder(clinicId: string, id: string) {
    const order = await this.prisma.imagingOrder.findFirst({
      where: { id, clinicId },
      include: ORDER_INCLUDE,
    });
    if (!order) throw new NotFoundException('Orden de imagenología no encontrada');
    return order;
  }

  private async assertDoctorOrderAccess(
    clinicId: string,
    order: OrderWithRelations,
    user?: AuthUser,
  ) {
    if (user?.role !== 'DOCTOR') return;
    if (order.doctorId === user.id) return;
    const appointment = await this.prisma.appointment.findFirst({
      where: {
        clinicId,
        patientId: order.patientId,
        doctorId: user.id,
      },
      select: { id: true },
    });
    if (!appointment) {
      throw new ForbiddenException('No tienes acceso a esta orden de imagenología');
    }
  }

  private sanitizeOrder(
    order: OrderWithRelations,
    user?: AuthUser,
  ): OrderWithRelations {
    const role = user?.role ?? '';
    const canSeeClinical = [
      'SUPER_ADMIN',
      'ADMIN',
      'IMAGING',
      'DOCTOR',
    ].includes(role);
    const canSeeDrafts = ['SUPER_ADMIN', 'ADMIN', 'IMAGING'].includes(role);

    const stripClinical = (item: OrderWithRelations['items'][number]) => ({
      ...item,
      safetyChecklist: null,
      technique: null,
      findings: null,
      impression: null,
      recommendation: null,
      reportNotes: null,
      externalStudyUrl: null,
      acquisitionNotes: null,
      corrections: [],
      attachments: [],
    });

    if (!canSeeClinical) {
      return {
        ...order,
        items: order.items.map(stripClinical),
      };
    }
    if (!canSeeDrafts) {
      return {
        ...order,
        items: order.items.map((item) =>
          item.status === ImagingOrderItemStatus.VALIDATED
            ? item
            : {
                ...item,
                technique: null,
                findings: null,
                impression: null,
                recommendation: null,
                reportNotes: null,
                externalStudyUrl: null,
                corrections: [],
                attachments: [],
              },
        ),
      };
    }
    return order;
  }

  async create(
    clinicId: string,
    actorId: string,
    dto: CreateImagingOrderDto,
    user?: AuthUser,
  ) {
    const source = dto.source ?? ImagingOrderSource.INTERNAL;
    let patientId = dto.patientId?.trim();
    let medicalRecordId = dto.medicalRecordId?.trim();
    let doctorId = dto.doctorId?.trim();

    if (source === ImagingOrderSource.INTERNAL) {
      if (!medicalRecordId) {
        throw new BadRequestException(
          'Una orden interna requiere historia clínica',
        );
      }
      const record = await this.prisma.medicalRecord.findFirst({
        where: { id: medicalRecordId, clinicId },
        select: { id: true, patientId: true, doctorId: true },
      });
      if (!record) throw new NotFoundException('Historia clínica no encontrada');
      if (patientId && patientId !== record.patientId) {
        throw new BadRequestException(
          'El paciente no coincide con la historia clínica',
        );
      }
      patientId = record.patientId;
      doctorId =
        doctorId ?? (user?.role === 'DOCTOR' ? user.id : record.doctorId);
      if (!doctorId) {
        throw new BadRequestException(
          'Una orden interna requiere médico solicitante',
        );
      }
      await this.assertDoctorPatientAccess(clinicId, patientId, user);
    } else {
      if (!patientId) {
        throw new BadRequestException('Debe indicar el paciente');
      }
      const patient = await this.prisma.patient.findFirst({
        where: { id: patientId, clinicId, isActive: true },
        select: { id: true },
      });
      if (!patient) throw new NotFoundException('Paciente no encontrado');
      medicalRecordId = undefined;
      doctorId = undefined;
      if (
        source === ImagingOrderSource.EXTERNAL &&
        !dto.externalDoctorName?.trim() &&
        !dto.externalClinicName?.trim()
      ) {
        throw new BadRequestException(
          'Indique el médico o la clínica de origen de la orden externa',
        );
      }
    }

    const studyIds = dto.items.map((item) => item.studyTypeId);
    const uniqueStudyIds = [...new Set(studyIds)];
    if (uniqueStudyIds.length !== studyIds.length) {
      throw new BadRequestException('No se puede repetir un estudio en la orden');
    }

    const studies = await this.prisma.imagingStudyType.findMany({
      where: { id: { in: uniqueStudyIds }, clinicId, isActive: true },
      include: STUDY_INCLUDE,
    });
    if (studies.length !== uniqueStudyIds.length) {
      throw new BadRequestException(
        'Uno o más estudios no existen, están inactivos o no pertenecen a la sede',
      );
    }
    const studyById = new Map(studies.map((study) => [study.id, study]));
    const orderedStudies = studyIds.map(
      (id) => studyById.get(id) as StudyWithRelations,
    );

    if (source === ImagingOrderSource.DIRECT) {
      const restricted = orderedStudies.filter(
        (study) => study.requiresMedicalOrder,
      );
      if (restricted.length > 0) {
        throw new BadRequestException(
          `Estos estudios requieren orden médica: ${restricted
            .map((study) => study.name)
            .join(', ')}`,
        );
      }
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const orderNumber = await this.sequences.nextNumber(
        tx,
        clinicId,
        DocumentSequenceType.IMAGING_ORDER,
        'IMG',
      );
      return tx.imagingOrder.create({
        data: {
          clinicId,
          orderNumber,
          source,
          priority: dto.priority ?? ImagingOrderPriority.ROUTINE,
          medicalRecordId: medicalRecordId ?? null,
          patientId: patientId as string,
          doctorId: doctorId ?? null,
          requestedByUserId: actorId,
          externalDoctorName: dto.externalDoctorName?.trim() || null,
          externalClinicName: dto.externalClinicName?.trim() || null,
          externalOrderReference: dto.externalOrderReference?.trim() || null,
          clinicalIndication: dto.clinicalIndication?.trim() || null,
          notes: dto.notes?.trim() || null,
          items: {
            create: orderedStudies.map((study) => ({
              studyTypeId: study.id,
              studyCode: study.code,
              studyName: study.name,
              modality: study.modality,
              bodyPart: study.bodyPart,
              unitPrice: study.serviceCatalogItem?.price ?? study.price,
            })),
          },
        },
        include: ORDER_INCLUDE,
      });
    });

    await this.audit.log({
      userId: actorId,
      action: 'CREATE',
      entity: 'ImagingOrder',
      entityId: created.id,
      newData: {
        orderNumber: created.orderNumber,
        source: created.source,
        patientId: created.patientId,
        studies: created.items.map((item) => item.studyCode),
      },
    });

    try {
      await this.serviceOrders.createFromImagingOrder(
        clinicId,
        actorId,
        created.id,
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo generar la orden de servicio para ${created.orderNumber}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    const full = await this.loadOrder(clinicId, created.id);
    return { success: true, data: this.sanitizeOrder(full, user) };
  }

  private async assertDoctorPatientAccess(
    clinicId: string,
    patientId: string,
    user?: AuthUser,
  ) {
    if (user?.role !== 'DOCTOR') return;
    const appointment = await this.prisma.appointment.findFirst({
      where: {
        clinicId,
        patientId,
        doctorId: user.id,
        status: { not: AppointmentStatus.CANCELLED },
      },
      select: { id: true },
    });
    if (!appointment) {
      throw new ForbiddenException('No tienes acceso a este paciente');
    }
  }

  async acquireItem(
    clinicId: string,
    actorId: string,
    orderId: string,
    itemId: string,
    dto: AcquireImagingItemDto,
    user?: AuthUser,
  ) {
    const order = await this.loadOrder(clinicId, orderId);
    if (order.status === ImagingOrderStatus.CANCELLED) {
      throw new BadRequestException('La orden está anulada');
    }
    if (order.status === ImagingOrderStatus.COMPLETED) {
      throw new BadRequestException('La orden ya está completada');
    }
    const item = order.items.find((entry) => entry.id === itemId);
    if (!item) {
      throw new NotFoundException('El estudio no pertenece a esta orden');
    }
    if (item.status !== ImagingOrderItemStatus.PENDING) {
      throw new ConflictException('El estudio ya fue realizado o validado');
    }

    const serviceOrder = order.serviceOrder;
    if (!serviceOrder) {
      throw new BadRequestException(
        'La orden no tiene orden de servicio. Genere la orden de servicio antes de realizar el estudio.',
      );
    }
    if (serviceOrder.status === ServiceOrderStatus.CANCELLED) {
      throw new BadRequestException('La orden de servicio está anulada');
    }

    const paidAmount = decimalToNumber(serviceOrder.paidAmount) ?? 0;
    const payable = decimalToNumber(serviceOrder.patientPayable) ?? 0;
    const hasAdvance =
      paidAmount > 0 ||
      serviceOrder.status === ServiceOrderStatus.PARTIALLY_PAID ||
      serviceOrder.status === ServiceOrderStatus.PAID ||
      payable <= 0;
    if (!hasAdvance) {
      const canOverride =
        dto.authorizeUnpaid === true &&
        ['SUPER_ADMIN', 'ADMIN'].includes(user?.role ?? '');
      if (!canOverride) {
        throw new ConflictException(
          'Registre al menos un adelanto antes de realizar el estudio',
        );
      }
    }

    const study = item.studyType;
    const checklist = dto.safetyChecklist ?? {};
    if (study.requiresPregnancyCheck && checklist.pregnancyScreened !== true) {
      throw new BadRequestException(
        'Debe confirmar la evaluación de embarazo antes de realizar el estudio',
      );
    }
    if (study.requiresContrast) {
      if (checklist.allergiesReviewed !== true) {
        throw new BadRequestException(
          'Debe confirmar la revisión de alergias antes de administrar contraste',
        );
      }
      if (checklist.consentSigned !== true) {
        throw new BadRequestException(
          'Debe confirmar el consentimiento informado antes de administrar contraste',
        );
      }
    }

    const authorizationNote = dto.authorizeUnpaid
      ? `Estudio autorizado sin pago: ${dto.authorizationReason?.trim() || 'sin motivo'}`
      : null;
    const notes = [dto.notes?.trim(), authorizationNote]
      .filter(Boolean)
      .join(' · ');

    const supplyLines = study.supplies.map((supply) => ({
      productId: supply.productId,
      quantity: supply.quantity,
      reason: `Consumo de imagenología ${order.orderNumber}: ${supply.product.name}`,
      reference: `IMG:${order.orderNumber}`,
    }));

    const safetyChecklist = {
      pregnancyScreened: checklist.pregnancyScreened ?? false,
      allergiesReviewed: checklist.allergiesReviewed ?? false,
      consentSigned: checklist.consentSigned ?? false,
      contrastAdministered: checklist.contrastAdministered ?? false,
      ...(checklist.notes?.trim() ? { notes: checklist.notes.trim() } : {}),
    };

    await this.prisma.$transaction(async (tx) => {
      if (supplyLines.length > 0) {
        await this.inventory.consumeForReference(
          tx,
          clinicId,
          actorId,
          supplyLines,
        );
      }
      const performedAt = new Date();
      await tx.imagingOrderItem.update({
        where: { id: itemId },
        data: {
          status: ImagingOrderItemStatus.ACQUIRED,
          performedAt,
          performedByUserId: actorId,
          acquisitionNotes: notes || null,
          safetyChecklist: safetyChecklist as Prisma.InputJsonValue,
          externalStudyUrl: dto.externalStudyUrl?.trim() || null,
          ...(supplyLines.length > 0 && { suppliesConsumedAt: performedAt }),
        },
      });
      if (order.status === ImagingOrderStatus.REQUESTED) {
        await tx.imagingOrder.update({
          where: { id: orderId },
          data: { status: ImagingOrderStatus.IN_PROGRESS },
        });
      }
      await this.audit.log(
        {
          userId: actorId,
          action: 'UPDATE',
          entity: 'ImagingOrder',
          entityId: orderId,
          newData: {
            itemId,
            status: ImagingOrderItemStatus.ACQUIRED,
            performedAt,
            suppliesConsumed: supplyLines,
          },
        },
        tx,
      );
    });

    const updated = await this.loadOrder(clinicId, orderId);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  async saveReport(
    clinicId: string,
    actorId: string,
    orderId: string,
    itemId: string,
    dto: SaveImagingReportDto,
    user?: AuthUser,
  ) {
    const order = await this.loadOrder(clinicId, orderId);
    if (order.status === ImagingOrderStatus.CANCELLED) {
      throw new BadRequestException('La orden está anulada');
    }
    const item = order.items.find((entry) => entry.id === itemId);
    if (!item) {
      throw new NotFoundException('El estudio no pertenece a esta orden');
    }
    if (item.status === ImagingOrderItemStatus.PENDING) {
      throw new BadRequestException(
        'Debe realizar el estudio antes de registrar el informe',
      );
    }
    if (item.status === ImagingOrderItemStatus.VALIDATED) {
      throw new ConflictException(
        'El informe ya está validado; use la corrección con motivo',
      );
    }

    const data: Prisma.ImagingOrderItemUpdateInput = {
      reportedAt: new Date(),
      reportedBy: { connect: { id: actorId } },
    };
    if (dto.technique !== undefined) {
      data.technique = dto.technique.trim() || null;
    }
    if (dto.findings !== undefined) {
      data.findings = dto.findings.trim() || null;
    }
    if (dto.impression !== undefined) {
      data.impression = dto.impression.trim() || null;
    }
    if (dto.recommendation !== undefined) {
      data.recommendation = dto.recommendation.trim() || null;
    }
    if (dto.reportNotes !== undefined) {
      data.reportNotes = dto.reportNotes.trim() || null;
    }
    if (dto.externalStudyUrl !== undefined) {
      data.externalStudyUrl = dto.externalStudyUrl.trim() || null;
    }

    await this.prisma.imagingOrderItem.update({
      where: { id: itemId },
      data,
    });
    await this.audit.log({
      userId: actorId,
      action: 'UPDATE',
      entity: 'ImagingOrder',
      entityId: orderId,
      newData: { itemId, reportDraft: true },
    });

    const updated = await this.loadOrder(clinicId, orderId);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  async validate(
    clinicId: string,
    actorId: string,
    orderId: string,
    dto: ValidateImagingOrderDto,
    user?: AuthUser,
  ) {
    const order = await this.prisma.imagingOrder.findFirst({
      where: { id: orderId, clinicId },
      include: { items: { orderBy: { createdAt: 'asc' } } },
    });
    if (!order) throw new NotFoundException('Orden de imagenología no encontrada');
    if (order.status === ImagingOrderStatus.CANCELLED) {
      throw new BadRequestException('La orden está anulada');
    }
    if (order.status !== ImagingOrderStatus.IN_PROGRESS) {
      throw new BadRequestException(
        'La orden debe estar en proceso con estudios realizados para validar',
      );
    }

    const requestedIds = dto.itemIds?.length
      ? new Set(dto.itemIds)
      : new Set(order.items.map((item) => item.id));
    const targets = order.items.filter((item) => requestedIds.has(item.id));
    if (targets.length === 0) {
      throw new BadRequestException('No hay estudios para validar');
    }

    let completed = false;
    await this.prisma.$transaction(async (tx) => {
      for (const item of targets) {
        if (item.status === ImagingOrderItemStatus.VALIDATED) continue;
        if (item.status !== ImagingOrderItemStatus.ACQUIRED) {
          throw new BadRequestException(
            `El estudio ${item.studyName} no ha sido realizado`,
          );
        }
        const missing = [
          emptyText(item.technique) ? 'técnica' : null,
          emptyText(item.findings) ? 'hallazgos' : null,
          emptyText(item.impression) ? 'impresión diagnóstica' : null,
        ].filter(Boolean);
        if (missing.length > 0) {
          throw new BadRequestException(
            `Faltan campos del informe en ${item.studyName}: ${missing.join(', ')}`,
          );
        }
        await tx.imagingOrderItem.update({
          where: { id: item.id },
          data: {
            status: ImagingOrderItemStatus.VALIDATED,
            validatedByUserId: actorId,
            validatedAt: new Date(),
          },
        });
      }

      const allItems = await tx.imagingOrderItem.findMany({
        where: { imagingOrderId: orderId },
        select: { status: true },
      });
      const allValidated =
        allItems.length > 0 &&
        allItems.every(
          (item) => item.status === ImagingOrderItemStatus.VALIDATED,
        );
      completed = allValidated;
      await tx.imagingOrder.update({
        where: { id: orderId },
        data: allValidated
          ? {
              status: ImagingOrderStatus.COMPLETED,
              validatedAt: new Date(),
              validatedByUserId: actorId,
            }
          : { status: ImagingOrderStatus.IN_PROGRESS },
      });
      await this.audit.log(
        {
          userId: actorId,
          action: 'UPDATE',
          entity: 'ImagingOrder',
          entityId: orderId,
          newData: {
            validatedItems: targets.map((item) => item.id),
            complete: allValidated,
          },
        },
        tx,
      );
    });

    if (completed) {
      await this.notifications.onImagingOrderCompleted(orderId);
    }

    const updated = await this.loadOrder(clinicId, orderId);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  async correctItemReport(
    clinicId: string,
    actorId: string,
    orderId: string,
    itemId: string,
    dto: CorrectImagingReportDto,
    user?: AuthUser,
  ) {
    const reason = dto.reason.trim();
    if (!reason) {
      throw new BadRequestException('El motivo de corrección es obligatorio');
    }
    const order = await this.prisma.imagingOrder.findFirst({
      where: { id: orderId, clinicId },
      include: { items: { where: { id: itemId } } },
    });
    if (!order) throw new NotFoundException('Orden de imagenología no encontrada');
    const item = order.items[0];
    if (!item) {
      throw new NotFoundException('El estudio no pertenece a esta orden');
    }
    if (item.status !== ImagingOrderItemStatus.VALIDATED) {
      throw new BadRequestException(
        'Solo se pueden corregir informes ya validados',
      );
    }
    if (
      emptyText(dto.technique) ||
      emptyText(dto.findings) ||
      emptyText(dto.impression)
    ) {
      throw new BadRequestException(
        'La corrección requiere técnica, hallazgos e impresión diagnóstica',
      );
    }

    const previous = reportSnapshot(item);
    const next = {
      technique: dto.technique!.trim(),
      findings: dto.findings!.trim(),
      impression: dto.impression!.trim(),
      recommendation: dto.recommendation?.trim() || null,
      reportNotes: dto.reportNotes?.trim() || null,
      externalStudyUrl:
        dto.externalStudyUrl !== undefined
          ? dto.externalStudyUrl?.trim() || null
          : item.externalStudyUrl,
    };

    await this.prisma.$transaction(async (tx) => {
      await tx.imagingOrderItemCorrection.create({
        data: {
          imagingOrderItemId: item.id,
          reason,
          previousReport: previous as Prisma.InputJsonValue,
          correctedByUserId: actorId,
        },
      });
      await tx.imagingOrderItem.update({
        where: { id: item.id },
        data: {
          ...next,
          reportedAt: new Date(),
          reportedByUserId: actorId,
          validatedAt: new Date(),
          validatedByUserId: actorId,
        },
      });
      await this.audit.log(
        {
          userId: actorId,
          action: 'UPDATE',
          entity: 'ImagingOrder',
          entityId: orderId,
          oldData: { itemId: item.id, report: previous },
          newData: { itemId: item.id, correctionReason: reason, report: next },
        },
        tx,
      );
    });

    const updated = await this.loadOrder(clinicId, orderId);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  async cancel(
    clinicId: string,
    actorId: string,
    id: string,
    dto: CancelImagingOrderDto,
    user?: AuthUser,
  ) {
    const order = await this.loadOrder(clinicId, id);
    if (order.status === ImagingOrderStatus.COMPLETED) {
      throw new BadRequestException('No se puede anular una orden completada');
    }
    if (order.status === ImagingOrderStatus.CANCELLED) {
      throw new BadRequestException('La orden ya está anulada');
    }
    const paidAmount = decimalToNumber(order.serviceOrder?.paidAmount) ?? 0;
    const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user?.role ?? '');
    if (paidAmount > 0 && !isAdmin) {
      throw new ConflictException(
        'La orden tiene pagos registrados; solicita la anulación a administración',
      );
    }
    const reason = dto.reason.trim();
    if (!reason) throw new BadRequestException('El motivo es obligatorio');

    await this.prisma.imagingOrder.update({
      where: { id },
      data: {
        status: ImagingOrderStatus.CANCELLED,
        cancelledAt: new Date(),
        cancelledByUserId: actorId,
        cancelReason: reason,
      },
    });
    await this.audit.log({
      userId: actorId,
      action: 'CANCEL',
      entity: 'ImagingOrder',
      entityId: id,
      oldData: { status: order.status },
      newData: { status: ImagingOrderStatus.CANCELLED, reason },
    });
    const updated = await this.loadOrder(clinicId, id);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  async deliver(
    clinicId: string,
    actorId: string,
    id: string,
    dto: DeliverImagingOrderDto,
    user?: AuthUser,
  ) {
    const order = await this.loadOrder(clinicId, id);
    if (order.status !== ImagingOrderStatus.COMPLETED) {
      throw new BadRequestException(
        'Solo se pueden entregar informes de órdenes completadas',
      );
    }
    await this.prisma.imagingOrder.update({
      where: { id },
      data: {
        deliveredAt: new Date(),
        deliveredByUserId: actorId,
        deliveryMethod: dto.method?.trim() || 'PRINT',
      },
    });
    await this.audit.log({
      userId: actorId,
      action: 'UPDATE',
      entity: 'ImagingOrder',
      entityId: id,
      newData: { delivered: true, method: dto.method?.trim() || 'PRINT' },
    });
    const updated = await this.loadOrder(clinicId, id);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  // ─── Adjuntos ────────────────────────────────────────────────────────────

  async uploadAttachment(
    clinicId: string,
    actorId: string,
    orderId: string,
    itemId: string,
    file: Express.Multer.File | undefined,
    user?: AuthUser,
  ) {
    const order = await this.prisma.imagingOrder.findFirst({
      where: { id: orderId, clinicId },
      include: { items: { where: { id: itemId } } },
    });
    if (!order) throw new NotFoundException('Orden de imagenología no encontrada');
    const item = order.items[0];
    if (!item) {
      throw new NotFoundException('El estudio no pertenece a esta orden');
    }
    if (order.status === ImagingOrderStatus.CANCELLED) {
      throw new BadRequestException('La orden está anulada');
    }
    if (item.status === ImagingOrderItemStatus.PENDING) {
      throw new BadRequestException(
        'Realice el estudio antes de adjuntar archivos',
      );
    }
    if (!file) {
      throw new BadRequestException('Debe adjuntar un archivo en el campo "file"');
    }
    const maxMb = Number(this.config.get('UPLOAD_MAX_MB', 10));
    const maxBytes = maxMb * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new BadRequestException(
        `El archivo supera el tamaño máximo de ${maxMb} MB`,
      );
    }
    if (!ALLOWED_ATTACHMENT_MIME_TYPES.includes(file.mimetype)) {
      throw new BadRequestException(
        'Formato no permitido. Use PDF, JPEG, PNG o WebP (no se admite DICOM)',
      );
    }
    const extension = this.storage.extensionFor(file.mimetype, file.originalname);
    const safeBase =
      basename(file.originalname, extension)
        .replace(/[^\w.\- ()áéíóúÁÉÍÓÚñÑ]+/g, '_')
        .trim()
        .slice(0, 100) || 'estudio';
    const fileName = `${safeBase}${extension}`;
    const fileKey = this.storage.buildKey(clinicId, order.patientId, file.mimetype);
    await this.storage.save(fileKey, file.buffer);

    let attachment;
    try {
      attachment = await this.prisma.imagingStudyAttachment.create({
        data: {
          imagingOrderItemId: itemId,
          fileName,
          fileKey,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          uploadedByUserId: actorId,
        },
      });
    } catch (error) {
      await this.storage.delete(fileKey).catch(() => undefined);
      throw error;
    }
    await this.audit.log({
      userId: actorId,
      action: 'CREATE',
      entity: 'ImagingStudyAttachment',
      entityId: attachment.id,
      newData: {
        imagingOrderId: orderId,
        itemId,
        fileName,
        mimeType: file.mimetype,
        sizeBytes: file.size,
      },
    });
    const updated = await this.loadOrder(clinicId, orderId);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  async downloadAttachment(clinicId: string, attachmentId: string) {
    const attachment = await this.prisma.imagingStudyAttachment.findFirst({
      where: {
        id: attachmentId,
        imagingOrderItem: { imagingOrder: { clinicId } },
      },
    });
    if (!attachment) {
      throw new NotFoundException('Adjunto no encontrado');
    }
    try {
      const buffer = await this.storage.read(attachment.fileKey);
      return { attachment, buffer };
    } catch {
      throw new NotFoundException('Archivo no encontrado en el almacenamiento');
    }
  }

  async deleteAttachment(
    clinicId: string,
    actorId: string,
    orderId: string,
    attachmentId: string,
    user?: AuthUser,
  ) {
    const attachment = await this.prisma.imagingStudyAttachment.findFirst({
      where: {
        id: attachmentId,
        imagingOrderItem: { imagingOrderId: orderId, imagingOrder: { clinicId } },
      },
    });
    if (!attachment) throw new NotFoundException('Adjunto no encontrado');
    await this.prisma.imagingStudyAttachment.delete({ where: { id: attachmentId } });
    await this.storage.delete(attachment.fileKey).catch((error) => {
      this.logger.warn(
        `No se pudo borrar el archivo ${attachment.fileKey}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    });
    await this.audit.log({
      userId: actorId,
      action: 'DELETE',
      entity: 'ImagingStudyAttachment',
      entityId: attachment.id,
      oldData: {
        imagingOrderId: orderId,
        fileName: attachment.fileName,
        mimeType: attachment.mimeType,
      },
    });
    const updated = await this.loadOrder(clinicId, orderId);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  // ─── Catálogo de estudios ────────────────────────────────────────────────

  async studyTypes(clinicId: string, includeInactive = false) {
    const data = await this.prisma.imagingStudyType.findMany({
      where: {
        clinicId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: STUDY_INCLUDE,
      orderBy: [{ modality: 'asc' }, { name: 'asc' }],
    });
    return { success: true, data };
  }

  private async generateUniqueStudyCode(
    clinicId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? this.prisma;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const code = generateImagingStudyCode();
      const existing = await client.imagingStudyType.findFirst({
        where: { clinicId, code },
        select: { id: true },
      });
      if (!existing) return code;
    }
    throw new ConflictException('No se pudo generar un código de estudio único');
  }

  private async generateUniqueImagingServiceCode(
    clinicId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? this.prisma;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const code = generateServiceCode(ServiceArea.IMAGING);
      const existing = await client.serviceCatalogItem.findFirst({
        where: { clinicId, code },
        select: { id: true },
      });
      if (!existing) return code;
    }
    throw new ConflictException('No se pudo generar un código de servicio único');
  }

  private normalizeSupplies(supplies: ImagingStudySupplyDto[]) {
    const seen = new Set<string>();
    return supplies.map((supply) => {
      const productId = supply.productId.trim();
      if (!productId) {
        throw new BadRequestException('El insumo es obligatorio');
      }
      if (seen.has(productId)) {
        throw new BadRequestException('No se puede repetir un insumo en el estudio');
      }
      seen.add(productId);
      if (!Number.isInteger(supply.quantity) || supply.quantity < 1) {
        throw new BadRequestException(
          'La cantidad de insumo debe ser un entero mayor que cero',
        );
      }
      return { productId, quantity: supply.quantity };
    });
  }

  private async validateSupplyProducts(
    clinicId: string,
    supplies: Array<{ productId: string; quantity: number }>,
  ) {
    if (supplies.length === 0) return;
    const products = await this.prisma.product.findMany({
      where: {
        id: { in: supplies.map((supply) => supply.productId) },
        clinicId,
        isActive: true,
      },
      select: { id: true },
    });
    if (products.length !== supplies.length) {
      throw new BadRequestException(
        'Uno o más insumos no existen o están inactivos',
      );
    }
  }

  async createStudyType(
    clinicId: string,
    actorId: string,
    dto: CreateImagingStudyTypeDto,
  ) {
    const supplies = this.normalizeSupplies(dto.supplies ?? []);
    await this.validateSupplyProducts(clinicId, supplies);

    const created = await this.prisma.$transaction(async (tx) => {
      const studyCode = await this.generateUniqueStudyCode(clinicId, tx);
      const serviceCode = await this.generateUniqueImagingServiceCode(clinicId, tx);
      const serviceItem = await tx.serviceCatalogItem.create({
        data: {
          clinicId,
          code: serviceCode,
          area: ServiceArea.IMAGING,
          name: dto.name.trim(),
          description: dto.category?.trim() || null,
          price: dto.price,
          isActive: true,
        },
      });
      return tx.imagingStudyType.create({
        data: {
          clinicId,
          code: studyCode,
          name: dto.name.trim(),
          modality: dto.modality ?? ImagingModality.X_RAY,
          category: dto.category?.trim() || null,
          bodyPart: dto.bodyPart?.trim() || null,
          description: dto.description?.trim() || null,
          preparationInstructions:
            dto.preparationInstructions?.trim() || null,
          durationMinutes: dto.durationMinutes ?? null,
          turnaroundHours: dto.turnaroundHours ?? null,
          requiresMedicalOrder: dto.requiresMedicalOrder ?? true,
          requiresContrast: dto.requiresContrast ?? false,
          requiresPregnancyCheck: dto.requiresPregnancyCheck ?? false,
          price: dto.price,
          serviceCatalogItemId: serviceItem.id,
          ...(supplies.length > 0 && { supplies: { create: supplies } }),
        },
        include: STUDY_INCLUDE,
      });
    });

    await this.audit.log({
      userId: actorId,
      action: 'CREATE',
      entity: 'ImagingStudyType',
      entityId: created.id,
      newData: created,
    });
    return { success: true, data: created };
  }

  async updateStudyType(
    clinicId: string,
    actorId: string,
    id: string,
    dto: UpdateImagingStudyTypeDto,
  ) {
    const existing = await this.prisma.imagingStudyType.findFirst({
      where: { id, clinicId },
      include: STUDY_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException('Estudio de imagenología no encontrado');
    }
    const supplies =
      dto.supplies !== undefined ? this.normalizeSupplies(dto.supplies) : null;
    if (supplies) {
      await this.validateSupplyProducts(clinicId, supplies);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.ImagingStudyTypeUpdateInput = {};
      if (dto.name !== undefined) data.name = dto.name.trim();
      if (dto.modality !== undefined) data.modality = dto.modality;
      if (dto.category !== undefined) {
        data.category = dto.category?.trim() || null;
      }
      if (dto.bodyPart !== undefined) data.bodyPart = dto.bodyPart?.trim() || null;
      if (dto.description !== undefined) {
        data.description = dto.description?.trim() || null;
      }
      if (dto.preparationInstructions !== undefined) {
        data.preparationInstructions =
          dto.preparationInstructions?.trim() || null;
      }
      if (dto.durationMinutes !== undefined) {
        data.durationMinutes = dto.durationMinutes;
      }
      if (dto.turnaroundHours !== undefined) {
        data.turnaroundHours = dto.turnaroundHours;
      }
      if (dto.requiresMedicalOrder !== undefined) {
        data.requiresMedicalOrder = dto.requiresMedicalOrder;
      }
      if (dto.requiresContrast !== undefined) {
        data.requiresContrast = dto.requiresContrast;
      }
      if (dto.requiresPregnancyCheck !== undefined) {
        data.requiresPregnancyCheck = dto.requiresPregnancyCheck;
      }
      if (dto.price !== undefined) data.price = dto.price;
      if (supplies) {
        data.supplies = {
          deleteMany: {},
          create: supplies,
        };
      }
      await tx.imagingStudyType.update({ where: { id }, data });

      let serviceItemId = existing.serviceCatalogItemId;
      if (serviceItemId) {
        await tx.serviceCatalogItem.update({
          where: { id: serviceItemId },
          data: {
            ...(dto.name !== undefined && { name: dto.name.trim() }),
            ...(dto.category !== undefined && {
              description: dto.category?.trim() || null,
            }),
            ...(dto.price !== undefined && { price: dto.price }),
          },
        });
      } else {
        const serviceCode = await this.generateUniqueImagingServiceCode(clinicId, tx);
        const serviceItem = await tx.serviceCatalogItem.create({
          data: {
            clinicId,
            code: serviceCode,
            area: ServiceArea.IMAGING,
            name: dto.name?.trim() || existing.name,
            description: dto.category?.trim() || existing.category,
            price: dto.price ?? existing.price,
          },
        });
        serviceItemId = serviceItem.id;
        await tx.imagingStudyType.update({
          where: { id },
          data: { serviceCatalogItemId: serviceItemId },
        });
      }

      return tx.imagingStudyType.findFirstOrThrow({
        where: { id },
        include: STUDY_INCLUDE,
      });
    });

    await this.audit.log({
      userId: actorId,
      action: 'UPDATE',
      entity: 'ImagingStudyType',
      entityId: id,
      oldData: existing,
      newData: updated,
    });
    return { success: true, data: updated };
  }

  async imagingStudyImportTemplate(): Promise<Buffer> {
    return buildExcelTemplate({
      sheetName: 'Estudios',
      columns: IMAGING_IMPORT_COLUMNS,
      sampleRows: [
        [
          'EJEMPLO: Ecografía abdominal',
          'Ecografía',
          'Ecografía',
          'Abdomen',
          '180',
          '20',
          '1',
          'No',
          'No',
          'No',
          'Ayuno de 6 a 8 horas.',
          'Evaluación ecográfica de órganos abdominales.',
        ],
        [
          'EJEMPLO: Tomografía de tórax simple',
          'Tomografía',
          'Tomografía',
          'Tórax',
          '520',
          '15',
          '4',
          'Sí',
          'No',
          'Sí',
          'Retirar objetos metálicos de la zona.',
          'Estudio tomográfico de tórax sin contraste.',
        ],
      ],
      instructions: [
        'Completa una fila por estudio. Las filas que comienzan con "EJEMPLO:" se ignoran automáticamente.',
        'Columnas obligatorias: Nombre y Precio (Bs).',
        'Modalidad acepta: Rayos X, Ecografía, Tomografía, Resonancia magnética, Mamografía, Fluoroscopía u Otro. Si se deja vacía, se intenta inferir por el nombre o categoría.',
        'Columnas opcionales: Categoría, Región / parte del cuerpo, Duración (min), Tiempo de entrega (horas), Requiere orden médica, Requiere contraste, Control de embarazo, Preparación y Descripción.',
        'Los campos Sí/No aceptan Sí o No. Si Requiere orden médica queda vacío, se asume Sí; contraste y control de embarazo se asumen No.',
        'Si el estudio ya existe (mismo nombre, sin distinguir mayúsculas), se actualizan sus datos básicos sin borrar insumos configurados.',
        'El precio puede escribirse como 180, 180.50 o 1.234,56.',
        'Usa el formato .xlsx. No cambies los nombres de las columnas de la primera hoja.',
      ],
    });
  }

  async importStudyTypes(
    clinicId: string,
    actorId: string,
    file: Express.Multer.File | undefined,
  ) {
    if (!file) {
      throw new BadRequestException(
        'Debe adjuntar un archivo Excel (.xlsx) en el campo "file"',
      );
    }
    const sheet = await readExcelSheet(file.buffer);
    if (
      !hasColumn(sheet, 'Nombre', 'Estudio', 'Examen') ||
      !hasColumn(sheet, 'Precio (Bs)', 'Precio', 'Costo')
    ) {
      throw new BadRequestException(
        'La plantilla debe incluir al menos las columnas Nombre y Precio (Bs)',
      );
    }

    const errors: Array<{ row: number; name: string; message: string }> = [];
    let totalRows = 0;
    let created = 0;
    let updated = 0;

    const existing = await this.prisma.imagingStudyType.findMany({
      where: { clinicId },
      select: { id: true, name: true },
    });
    const existingByName = new Map(
      existing.map((study) => [study.name.trim().toLowerCase(), study]),
    );
    const seenNames = new Set<string>();

    for (const row of sheet.rows) {
      const rawName = cellValue(row, 'Nombre', 'Estudio', 'Examen');
      if (/^ejemplo\b/i.test(rawName)) continue;
      totalRows += 1;
      try {
        const name = rawName.trim();
        if (!name) throw new Error('El nombre del estudio es obligatorio');
        const key = name.toLowerCase();
        if (seenNames.has(key)) {
          throw new Error('El estudio está repetido en el archivo');
        }
        seenNames.add(key);

        const price = parseNumber(
          cellValue(row, 'Precio (Bs)', 'Precio', 'Costo'),
        );
        if (price === null || price < 0) {
          throw new Error('El precio debe ser un número mayor o igual a 0');
        }
        const modalityRaw = cellValue(row, 'Modalidad', 'Tipo', 'Tipo de estudio');
        const category =
          cellValue(row, 'Categoría', 'Categoria', 'Área', 'Area', 'Grupo') ||
          undefined;
        const bodyPart =
          cellValue(
            row,
            'Región / parte del cuerpo',
            'Region / parte del cuerpo',
            'Región',
            'Region',
            'Parte del cuerpo',
            'Zona',
          ) || undefined;
        const description =
          cellValue(row, 'Descripción', 'Descripcion', 'Detalle') || undefined;
        const preparationInstructions =
          cellValue(
            row,
            'Preparación',
            'Preparacion',
            'Indicaciones',
            'Indicaciones de preparación',
            'Preparación del paciente',
          ) || undefined;
        const durationMinutes = parseNonNegativeInteger(
          cellValue(row, 'Duración (min)', 'Duracion (min)', 'Duración', 'Duracion', 'Minutos'),
          'Duración',
        );
        const turnaroundHours = parseNonNegativeInteger(
          cellValue(
            row,
            'Tiempo de entrega (horas)',
            'Tiempo de entrega',
            'Horas',
          ),
          'Tiempo de entrega',
        );
        const requiresMedicalOrder = parseBoolean(
          cellValue(
            row,
            'Requiere orden médica',
            'Requiere orden medica',
            'Orden médica',
            'Orden medica',
          ),
        );
        const requiresContrast = parseBoolean(
          cellValue(row, 'Requiere contraste', 'Contraste'),
        );
        const requiresPregnancyCheck = parseBoolean(
          cellValue(
            row,
            'Control de embarazo',
            'Requiere control de embarazo',
            'Embarazo',
          ),
        );
        const modality = parseImagingModality(
          modalityRaw,
          `${category ?? ''} ${name} ${description ?? ''}`,
        );

        const current = existingByName.get(key);
        if (current) {
          await this.updateStudyType(clinicId, actorId, current.id, {
            name,
            ...(modality !== undefined && { modality }),
            category,
            bodyPart,
            description,
            preparationInstructions,
            durationMinutes: durationMinutes ?? undefined,
            turnaroundHours: turnaroundHours ?? undefined,
            requiresMedicalOrder,
            requiresContrast,
            requiresPregnancyCheck,
            price,
          });
          updated += 1;
        } else {
          const result = await this.createStudyType(clinicId, actorId, {
            name,
            modality: modality ?? ImagingModality.OTHER,
            category,
            bodyPart,
            description,
            preparationInstructions,
            durationMinutes: durationMinutes ?? undefined,
            turnaroundHours: turnaroundHours ?? undefined,
            requiresMedicalOrder: requiresMedicalOrder ?? true,
            requiresContrast: requiresContrast ?? false,
            requiresPregnancyCheck: requiresPregnancyCheck ?? false,
            price,
          });
          existingByName.set(key, {
            id: result.data.id,
            name,
          });
          created += 1;
        }
      } catch (error) {
        errors.push({
          row: row.rowNumber,
          name: rawName.trim() || '—',
          message:
            error instanceof Error ? error.message : 'No se pudo importar la fila',
        });
      }
    }

    return {
      success: true,
      data: {
        totalRows,
        created,
        updated,
        failed: errors.length,
        errors,
      },
    };
  }

  async setStudyTypeActive(
    clinicId: string,
    actorId: string,
    id: string,
    isActive: boolean,
  ) {
    const existing = await this.prisma.imagingStudyType.findFirst({
      where: { id, clinicId },
      include: STUDY_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException('Estudio de imagenología no encontrado');
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const study = await tx.imagingStudyType.update({
        where: { id },
        data: { isActive },
        include: STUDY_INCLUDE,
      });
      if (existing.serviceCatalogItemId) {
        await tx.serviceCatalogItem.update({
          where: { id: existing.serviceCatalogItemId },
          data: { isActive },
        });
      }
      return study;
    });
    await this.audit.log({
      userId: actorId,
      action: isActive ? 'UPDATE' : 'DEACTIVATE',
      entity: 'ImagingStudyType',
      entityId: id,
      newData: { isActive },
    });
    return { success: true, data: updated };
  }
}
