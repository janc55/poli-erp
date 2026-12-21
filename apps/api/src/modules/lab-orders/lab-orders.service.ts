import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AppointmentStatus,
  DocumentSequenceType,
  LabOrderItemStatus,
  LabOrderPriority,
  LabOrderSource,
  LabOrderStatus,
  LabResultFlag,
  LabValueType,
  Prisma,
  ServiceArea,
  ServiceOrderStatus,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';
import { ServiceOrdersService } from '../service-orders/service-orders.service';
import { NotificationsService } from '../notifications/notifications.service';
import { InventoryService } from '../inventory/inventory.service';
import { generateServiceCode } from '../service-catalog/service-code';
import type { AuthUser } from '../../shared/decorators/current-user.decorator';
import {
  CancelLabOrderDto,
  CollectLabOrderDto,
  CorrectLabItemResultsDto,
  CreateLabExamTypeDto,
  CreateLabOrderDto,
  DeliverLabOrderDto,
  LabExamSupplyDto,
  LabOrderQueryDto,
  LabResultInputDto,
  RecordLabResultsDto,
  UpdateLabExamTypeDto,
  ValidateLabOrderDto,
} from './dto/lab-order.dto';
import { generateLabExamCode, isValidLoinc } from './lab-code';
import {
  buildExcelTemplate,
  cellValue,
  hasColumn,
  parseBoolean,
  parseNonNegativeInteger,
  parseNumber,
  readExcelSheet,
} from '../../shared/excel/excel-import';

const LAB_IMPORT_COLUMNS = [
  { header: 'Nombre', width: 36 },
  { header: 'Categoría', width: 24 },
  { header: 'Tipo de muestra', width: 20 },
  { header: 'Método', width: 22 },
  { header: 'Precio (Bs)', width: 14 },
  { header: 'Tiempo de entrega (horas)', width: 18 },
  { header: 'Requiere orden médica', width: 18 },
  { header: 'Código LOINC', width: 16 },
];

const ORDER_INCLUDE = {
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
  collectedBy: { select: { id: true, firstName: true, lastName: true } },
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
      examType: {
        include: {
          analytes: { orderBy: { sortOrder: 'asc' as const } },
          supplies: {
            include: {
              product: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  unit: true,
                  stock: true,
                },
              },
            },
          },
        },
      },
      enteredBy: { select: { id: true, firstName: true, lastName: true } },
      validatedBy: { select: { id: true, firstName: true, lastName: true } },
      results: { orderBy: { createdAt: 'asc' as const } },
      corrections: {
        orderBy: { createdAt: 'desc' as const },
        include: {
          correctedBy: { select: { id: true, firstName: true, lastName: true } },
        },
      },
    },
  },
} satisfies Prisma.LabOrderInclude;

type OrderWithRelations = Prisma.LabOrderGetPayload<{
  include: typeof ORDER_INCLUDE;
}>;

const EXAM_INCLUDE = {
  serviceCatalogItem: {
    select: { id: true, code: true, name: true, price: true, isActive: true },
  },
  analytes: { orderBy: { sortOrder: 'asc' as const } },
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
} satisfies Prisma.LabExamTypeInclude;

type ExamWithRelations = Prisma.LabExamTypeGetPayload<{
  include: typeof EXAM_INCLUDE;
}>;

function decimalToNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function referenceLabel(analyte: {
  referenceMin: unknown;
  referenceMax: unknown;
  referenceText: string | null;
  unit: string | null;
}) {
  if (analyte.referenceText?.trim()) return analyte.referenceText.trim();
  const min = decimalToNumber(analyte.referenceMin);
  const max = decimalToNumber(analyte.referenceMax);
  const unit = analyte.unit ? ` ${analyte.unit}` : '';
  if (min !== null && max !== null) return `${min} - ${max}${unit}`;
  if (max !== null) return `<= ${max}${unit}`;
  if (min !== null) return `>= ${min}${unit}`;
  return null;
}

function evaluateFlag(
  analyte: {
    referenceMin: unknown;
    referenceMax: unknown;
    criticalMin: unknown;
    criticalMax: unknown;
  },
  value: number,
): LabResultFlag {
  const criticalMin = decimalToNumber(analyte.criticalMin);
  const criticalMax = decimalToNumber(analyte.criticalMax);
  const referenceMin = decimalToNumber(analyte.referenceMin);
  const referenceMax = decimalToNumber(analyte.referenceMax);

  if (criticalMin !== null && value < criticalMin) {
    return LabResultFlag.CRITICAL_LOW;
  }
  if (criticalMax !== null && value > criticalMax) {
    return LabResultFlag.CRITICAL_HIGH;
  }
  if (referenceMin !== null && value < referenceMin) return LabResultFlag.LOW;
  if (referenceMax !== null && value > referenceMax) return LabResultFlag.HIGH;
  return LabResultFlag.NORMAL;
}

@Injectable()
export class LabOrdersService {
  private readonly logger = new Logger('LabOrders');

  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private sequences: DocumentSequenceService,
    private serviceOrders: ServiceOrdersService,
    private notifications: NotificationsService,
    private inventory: InventoryService,
  ) {}

  async list(clinicId: string, query: LabOrderQueryDto, user?: AuthUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const and: Prisma.LabOrderWhereInput[] = [{ clinicId }];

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
          { patient: { firstName: { contains: term, mode: 'insensitive' } } },
          { patient: { lastName: { contains: term, mode: 'insensitive' } } },
          { patient: { dni: { contains: term, mode: 'insensitive' } } },
        ],
      });
    }

    const whereBase: Prisma.LabOrderWhereInput = { AND: and };
    const where: Prisma.LabOrderWhereInput = {
      ...whereBase,
      ...(query.status && { status: query.status as LabOrderStatus }),
    };

    const [data, total, statusRows] = await Promise.all([
      this.prisma.labOrder.findMany({
        where,
        include: ORDER_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.labOrder.count({ where }),
      this.prisma.labOrder.groupBy({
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
      if (row.status === LabOrderStatus.REQUESTED) summary.requested = count;
      if (row.status === LabOrderStatus.IN_PROGRESS) summary.inProgress = count;
      if (row.status === LabOrderStatus.COMPLETED) summary.completed = count;
      if (row.status === LabOrderStatus.CANCELLED) summary.cancelled = count;
    }

    return {
      success: true,
      data: data.map((order) => this.sanitizeOrder(order, user)),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      summary,
    };
  }

  async pending(clinicId: string, user?: AuthUser) {
    const doctorWhere: Prisma.LabOrderWhereInput =
      user?.role === 'DOCTOR'
        ? {
            OR: [
              { doctorId: user.id },
              { patient: { appointments: { some: { doctorId: user.id } } } },
            ],
          }
        : {};
    const data = await this.prisma.labOrder.findMany({
      where: {
        clinicId,
        status: {
          in: [LabOrderStatus.REQUESTED, LabOrderStatus.IN_PROGRESS],
        },
        ...doctorWhere,
      },
      include: ORDER_INCLUDE,
      orderBy: { createdAt: 'asc' },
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
    const order = await this.prisma.labOrder.findFirst({
      where: { id, clinicId },
      include: ORDER_INCLUDE,
    });
    if (!order) throw new NotFoundException('Orden de laboratorio no encontrada');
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
      throw new ForbiddenException('No tienes acceso a esta orden de laboratorio');
    }
  }

  private sanitizeOrder(
    order: OrderWithRelations,
    user?: AuthUser,
  ): OrderWithRelations {
    const role = user?.role ?? '';
    const canSeeResults = [
      'SUPER_ADMIN',
      'ADMIN',
      'LAB',
      'DOCTOR',
    ].includes(role);
    const canSeeDrafts = ['SUPER_ADMIN', 'ADMIN', 'LAB'].includes(role);

    if (!canSeeResults) {
      return {
        ...order,
        items: order.items.map((item) => ({
          ...item,
          results: [],
          corrections: [],
        })),
      };
    }
    if (!canSeeDrafts) {
      return {
        ...order,
        items: order.items.map((item) =>
          item.status === LabOrderItemStatus.VALIDATED
            ? item
            : { ...item, results: [] },
        ),
      };
    }
    return order;
  }

  async create(
    clinicId: string,
    actorId: string,
    dto: CreateLabOrderDto,
    user?: AuthUser,
  ) {
    const source = dto.source ?? LabOrderSource.INTERNAL;
    let patientId = dto.patientId?.trim();
    let medicalRecordId = dto.medicalRecordId?.trim();
    let doctorId = dto.doctorId?.trim();

    if (source === LabOrderSource.INTERNAL) {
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
        source === LabOrderSource.EXTERNAL &&
        !dto.externalDoctorName?.trim() &&
        !dto.externalClinicName?.trim()
      ) {
        throw new BadRequestException(
          'Indique el médico o la clínica de origen de la orden externa',
        );
      }
    }

    const examIds = dto.items.map((item) => item.examTypeId);
    const uniqueExamIds = [...new Set(examIds)];
    if (uniqueExamIds.length !== examIds.length) {
      throw new BadRequestException('No se puede repetir un examen en la orden');
    }

    const exams = await this.prisma.labExamType.findMany({
      where: { id: { in: uniqueExamIds }, clinicId, isActive: true },
      include: EXAM_INCLUDE,
    });
    if (exams.length !== uniqueExamIds.length) {
      throw new BadRequestException(
        'Uno o más exámenes no existen, están inactivos o no pertenecen a la sede',
      );
    }
    const examById = new Map(exams.map((exam) => [exam.id, exam]));
    const orderedExams = examIds.map((id) => examById.get(id) as ExamWithRelations);

    if (source === LabOrderSource.DIRECT) {
      const restricted = orderedExams.filter((exam) => exam.requiresMedicalOrder);
      if (restricted.length > 0) {
        throw new BadRequestException(
          `Estos exámenes requieren orden médica: ${restricted
            .map((exam) => exam.name)
            .join(', ')}`,
        );
      }
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const orderNumber = await this.sequences.nextNumber(
        tx,
        clinicId,
        DocumentSequenceType.LAB_ORDER,
        'LAB',
      );
      return tx.labOrder.create({
        data: {
          clinicId,
          orderNumber,
          source,
          priority: dto.priority ?? LabOrderPriority.ROUTINE,
          medicalRecordId: medicalRecordId ?? null,
          patientId: patientId as string,
          doctorId: doctorId ?? null,
          requestedByUserId: actorId,
          externalDoctorName: dto.externalDoctorName?.trim() || null,
          externalClinicName: dto.externalClinicName?.trim() || null,
          externalOrderReference: dto.externalOrderReference?.trim() || null,
          notes: dto.notes?.trim() || null,
          items: {
            create: orderedExams.map((exam) => ({
              examTypeId: exam.id,
              examCode: exam.code,
              examName: exam.name,
              sampleType: exam.sampleType,
              unitPrice: exam.serviceCatalogItem?.price ?? exam.price,
            })),
          },
        },
        include: ORDER_INCLUDE,
      });
    });

    await this.audit.log({
      userId: actorId,
      action: 'CREATE',
      entity: 'LabOrder',
      entityId: created.id,
      newData: {
        orderNumber: created.orderNumber,
        source: created.source,
        patientId: created.patientId,
        exams: created.items.map((item) => item.examCode),
      },
    });

    try {
      await this.serviceOrders.createFromLabOrder(clinicId, actorId, created.id);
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

  async collect(
    clinicId: string,
    actorId: string,
    id: string,
    dto: CollectLabOrderDto,
    user?: AuthUser,
  ) {
    const order = await this.loadOrder(clinicId, id);
    if (order.status !== LabOrderStatus.REQUESTED) {
      throw new BadRequestException(
        'La orden no está pendiente de toma de muestra',
      );
    }

    const serviceOrder = order.serviceOrder;
    if (!serviceOrder) {
      throw new BadRequestException(
        'La orden no tiene orden de servicio. Genere la orden de servicio antes de tomar la muestra.',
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
          'Registre al menos un adelanto antes de tomar la muestra',
        );
      }
    }

    const authorizationNote = dto.authorizeUnpaid
      ? `Toma autorizada sin pago: ${dto.authorizationReason?.trim() || 'sin motivo'}`
      : null;
    const notes = [dto.notes?.trim(), authorizationNote]
      .filter(Boolean)
      .join(' · ');

    const supplyMap = new Map<
      string,
      { productId: string; name: string; quantity: number }
    >();
    for (const item of order.items) {
      for (const supply of item.examType.supplies ?? []) {
        const current = supplyMap.get(supply.productId);
        supplyMap.set(supply.productId, {
          productId: supply.productId,
          name: supply.product.name,
          quantity: (current?.quantity ?? 0) + supply.quantity,
        });
      }
    }
    const supplyLines = Array.from(supplyMap.values()).map((supply) => ({
      productId: supply.productId,
      quantity: supply.quantity,
      reason: `Consumo de laboratorio ${order.orderNumber}: ${supply.name}`,
      reference: `LAB:${order.orderNumber}`,
    }));

    await this.prisma.$transaction(async (tx) => {
      if (supplyLines.length > 0) {
        await this.inventory.consumeForReference(
          tx,
          clinicId,
          actorId,
          supplyLines,
        );
      }
      const collectedAt = new Date();
      await tx.labOrder.update({
        where: { id },
        data: {
          status: LabOrderStatus.IN_PROGRESS,
          collectedAt,
          collectedByUserId: actorId,
          collectionNotes: notes || null,
          ...(supplyLines.length > 0 && { suppliesConsumedAt: collectedAt }),
        },
      });
      await this.audit.log(
        {
          userId: actorId,
          action: 'UPDATE',
          entity: 'LabOrder',
          entityId: id,
          newData: {
            status: LabOrderStatus.IN_PROGRESS,
            collectedAt,
            suppliesConsumed: supplyLines,
          },
        },
        tx,
      );
    });

    const updated = await this.loadOrder(clinicId, id);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  async recordResults(
    clinicId: string,
    actorId: string,
    id: string,
    dto: RecordLabResultsDto,
    user?: AuthUser,
  ) {
    const order = await this.prisma.labOrder.findFirst({
      where: { id, clinicId },
      include: {
        items: {
          include: {
            examType: { include: { analytes: { orderBy: { sortOrder: 'asc' } } } },
            results: true,
          },
        },
      },
    });
    if (!order) throw new NotFoundException('Orden de laboratorio no encontrada');
    if (order.status === LabOrderStatus.REQUESTED) {
      throw new BadRequestException(
        'Debe registrar la toma de muestra antes de ingresar resultados',
      );
    }
    if (order.status !== LabOrderStatus.IN_PROGRESS) {
      throw new ConflictException(
        'Solo se pueden ingresar resultados en órdenes en proceso',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (const input of dto.items) {
        const orderItem = order.items.find(
          (item) => item.id === input.labOrderItemId,
        );
        if (!orderItem) {
          throw new NotFoundException(
            'El examen no pertenece a esta orden de laboratorio',
          );
        }
        if (orderItem.status === LabOrderItemStatus.VALIDATED) {
          throw new ConflictException(
            `El examen ${orderItem.examName} ya está validado`,
          );
        }

        const analyteById = new Map(
          orderItem.examType.analytes.map((analyte) => [analyte.id, analyte]),
        );
        for (const resultInput of input.results ?? []) {
          const analyte = analyteById.get(resultInput.analyteId);
          if (!analyte) {
            throw new BadRequestException(
              'El analito no pertenece al examen de la orden',
            );
          }

          let valueNumeric: number | null = null;
          let valueText: string | null = null;
          if (analyte.valueType === LabValueType.NUMBER) {
            if (
              resultInput.valueNumeric === undefined ||
              resultInput.valueNumeric === null ||
              Number.isNaN(resultInput.valueNumeric)
            ) {
              const maybeText = resultInput.valueText?.trim();
              if (!maybeText) {
                await tx.labResult.deleteMany({
                  where: {
                    labOrderItemId: orderItem.id,
                    analyteId: analyte.id,
                  },
                });
                continue;
              }
              throw new BadRequestException(
                `El resultado de ${analyte.name} debe ser numérico`,
              );
            }
            valueNumeric = Number(resultInput.valueNumeric);
            if (!Number.isFinite(valueNumeric)) {
              throw new BadRequestException(
                `El resultado de ${analyte.name} debe ser numérico`,
              );
            }
          } else {
            const text = resultInput.valueText?.trim();
            if (!text) {
              await tx.labResult.deleteMany({
                where: {
                  labOrderItemId: orderItem.id,
                  analyteId: analyte.id,
                },
              });
              continue;
            }
            if (
              analyte.valueType === LabValueType.SELECT &&
              Array.isArray(analyte.options) &&
              analyte.options.length > 0 &&
              !analyte.options.includes(text)
            ) {
              throw new BadRequestException(
                `Valor no permitido para ${analyte.name}`,
              );
            }
            valueText = text;
          }

          const flag =
            analyte.valueType === LabValueType.NUMBER && valueNumeric !== null
              ? evaluateFlag(analyte, valueNumeric)
              : null;
          const referenceText = referenceLabel(analyte);
          await tx.labResult.upsert({
            where: {
              labOrderItemId_analyteId: {
                labOrderItemId: orderItem.id,
                analyteId: analyte.id,
              },
            },
            create: {
              labOrderItemId: orderItem.id,
              analyteId: analyte.id,
              analyteCode: analyte.code,
              analyteName: analyte.name,
              unit: analyte.unit,
              valueNumeric,
              valueText,
              flag,
              referenceText,
            },
            update: {
              analyteCode: analyte.code,
              analyteName: analyte.name,
              unit: analyte.unit,
              valueNumeric,
              valueText,
              flag,
              referenceText,
            },
          });
        }

        const count = await tx.labResult.count({
          where: { labOrderItemId: orderItem.id },
        });
        await tx.labOrderItem.update({
          where: { id: orderItem.id },
          data: {
            status:
              count > 0
                ? LabOrderItemStatus.ENTERED
                : LabOrderItemStatus.PENDING,
            resultNotes: input.resultNotes?.trim() || null,
            enteredByUserId: actorId,
            enteredAt: new Date(),
          },
        });
      }

      await this.audit.log(
        {
          userId: actorId,
          action: 'UPDATE',
          entity: 'LabOrder',
          entityId: id,
          newData: { resultsEntered: dto.items.length },
        },
        tx,
      );
    });

    const updated = await this.loadOrder(clinicId, id);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  async validate(
    clinicId: string,
    actorId: string,
    id: string,
    dto: ValidateLabOrderDto,
    user?: AuthUser,
  ) {
    const order = await this.prisma.labOrder.findFirst({
      where: { id, clinicId },
      include: {
        items: {
          include: {
            examType: { include: { analytes: true } },
            results: true,
          },
        },
      },
    });
    if (!order) throw new NotFoundException('Orden de laboratorio no encontrada');
    if (order.status === LabOrderStatus.CANCELLED) {
      throw new BadRequestException('La orden está anulada');
    }
    if (order.status !== LabOrderStatus.IN_PROGRESS) {
      throw new BadRequestException(
        'La orden debe estar en proceso con muestra tomada para validar',
      );
    }

    const requestedIds = dto.itemIds?.length
      ? new Set(dto.itemIds)
      : new Set(order.items.map((item) => item.id));
    const targets = order.items.filter((item) => requestedIds.has(item.id));
    if (targets.length === 0) {
      throw new BadRequestException('No hay exámenes para validar');
    }

    let completed = false;
    await this.prisma.$transaction(async (tx) => {
      for (const item of targets) {
        if (item.status === LabOrderItemStatus.VALIDATED) continue;
        if (item.status !== LabOrderItemStatus.ENTERED) {
          throw new BadRequestException(
            `El examen ${item.examName} no tiene resultados para validar`,
          );
        }
        const resultByAnalyte = new Map(
          item.results.map((result) => [result.analyteId, result]),
        );
        const missing = item.examType.analytes.filter((analyte) => {
          const result = resultByAnalyte.get(analyte.id);
          if (!result) return true;
          if (analyte.valueType === LabValueType.NUMBER) {
            return result.valueNumeric === null;
          }
          return !result.valueText?.trim();
        });
        if (missing.length > 0) {
          throw new BadRequestException(
            `Faltan resultados en ${item.examName}: ${missing
              .map((analyte) => analyte.name)
              .join(', ')}`,
          );
        }
        await tx.labOrderItem.update({
          where: { id: item.id },
          data: {
            status: LabOrderItemStatus.VALIDATED,
            validatedByUserId: actorId,
            validatedAt: new Date(),
          },
        });
      }

      const allItems = await tx.labOrderItem.findMany({
        where: { labOrderId: id },
        select: { status: true },
      });
      const complete =
        allItems.length > 0 &&
        allItems.every(
          (item) => item.status === LabOrderItemStatus.VALIDATED,
        );
      completed = complete;
      await tx.labOrder.update({
        where: { id },
        data: complete
          ? {
              status: LabOrderStatus.COMPLETED,
              validatedAt: new Date(),
              validatedByUserId: actorId,
            }
          : { status: LabOrderStatus.IN_PROGRESS },
      });
      await this.audit.log(
        {
          userId: actorId,
          action: 'UPDATE',
          entity: 'LabOrder',
          entityId: id,
          newData: { validatedItems: targets.map((item) => item.id), complete },
        },
        tx,
      );
    });

    if (completed) {
      await this.notifications.onLabOrderCompleted(id);
    }

    const updated = await this.loadOrder(clinicId, id);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  private resolveResultInput(
    analyte: {
      id: string;
      code: string;
      name: string;
      unit: string | null;
      valueType: LabValueType;
      options: Prisma.JsonValue;
      referenceMin: unknown;
      referenceMax: unknown;
      referenceText: string | null;
      criticalMin: unknown;
      criticalMax: unknown;
    },
    input: LabResultInputDto,
  ):
    | {
        analyteId: string;
        analyteCode: string;
        analyteName: string;
        unit: string | null;
        valueNumeric: number | null;
        valueText: string | null;
        flag: LabResultFlag | null;
        referenceText: string | null;
      }
    | null {
    let valueNumeric: number | null = null;
    let valueText: string | null = null;

    if (analyte.valueType === LabValueType.NUMBER) {
      if (
        input.valueNumeric === undefined ||
        input.valueNumeric === null ||
        Number.isNaN(input.valueNumeric)
      ) {
        const maybeText = input.valueText?.trim();
        if (!maybeText) return null;
        throw new BadRequestException(
          `El resultado de ${analyte.name} debe ser numérico`,
        );
      }
      valueNumeric = Number(input.valueNumeric);
      if (!Number.isFinite(valueNumeric)) {
        throw new BadRequestException(
          `El resultado de ${analyte.name} debe ser numérico`,
        );
      }
    } else {
      const text = input.valueText?.trim();
      if (!text) return null;
      if (
        analyte.valueType === LabValueType.SELECT &&
        Array.isArray(analyte.options) &&
        analyte.options.length > 0 &&
        !analyte.options.includes(text)
      ) {
        throw new BadRequestException(
          `Valor no permitido para ${analyte.name}`,
        );
      }
      valueText = text;
    }

    const flag =
      analyte.valueType === LabValueType.NUMBER && valueNumeric !== null
        ? evaluateFlag(analyte, valueNumeric)
        : null;
    return {
      analyteId: analyte.id,
      analyteCode: analyte.code,
      analyteName: analyte.name,
      unit: analyte.unit,
      valueNumeric,
      valueText,
      flag,
      referenceText: referenceLabel(analyte),
    };
  }

  async correctItemResults(
    clinicId: string,
    actorId: string,
    orderId: string,
    itemId: string,
    dto: CorrectLabItemResultsDto,
    user?: AuthUser,
  ) {
    const reason = dto.reason.trim();
    if (!reason) {
      throw new BadRequestException('El motivo de corrección es obligatorio');
    }
    const order = await this.prisma.labOrder.findFirst({
      where: { id: orderId, clinicId },
      include: {
        items: {
          where: { id: itemId },
          include: {
            examType: { include: { analytes: { orderBy: { sortOrder: 'asc' } } } },
            results: true,
          },
        },
      },
    });
    if (!order) throw new NotFoundException('Orden de laboratorio no encontrada');
    const item = order.items[0];
    if (!item) {
      throw new NotFoundException('El examen no pertenece a esta orden');
    }
    if (item.status !== LabOrderItemStatus.VALIDATED) {
      throw new BadRequestException(
        'Solo se pueden corregir exámenes ya validados',
      );
    }

    const inputByAnalyte = new Map(
      dto.results.map((result) => [result.analyteId, result]),
    );
    const normalized = item.examType.analytes.map((analyte) => {
      const input = inputByAnalyte.get(analyte.id);
      if (!input) {
        throw new BadRequestException(
          `Falta el resultado de ${analyte.name} en la corrección`,
        );
      }
      const resolved = this.resolveResultInput(analyte, input);
      if (!resolved) {
        throw new BadRequestException(
          `Complete el resultado de ${analyte.name} en la corrección`,
        );
      }
      return resolved;
    });

    const previousResults = item.results.map((result) => ({
      analyteId: result.analyteId,
      analyteCode: result.analyteCode,
      analyteName: result.analyteName,
      unit: result.unit,
      valueNumeric: decimalToNumber(result.valueNumeric),
      valueText: result.valueText,
      flag: result.flag,
      referenceText: result.referenceText,
    }));

    await this.prisma.$transaction(async (tx) => {
      await tx.labOrderItemCorrection.create({
        data: {
          labOrderItemId: item.id,
          reason,
          previousResults: previousResults as Prisma.InputJsonValue,
          previousResultNotes: item.resultNotes,
          correctedByUserId: actorId,
        },
      });
      for (const result of normalized) {
        await tx.labResult.upsert({
          where: {
            labOrderItemId_analyteId: {
              labOrderItemId: item.id,
              analyteId: result.analyteId,
            },
          },
          create: {
            labOrderItemId: item.id,
            ...result,
          },
          update: {
            analyteCode: result.analyteCode,
            analyteName: result.analyteName,
            unit: result.unit,
            valueNumeric: result.valueNumeric,
            valueText: result.valueText,
            flag: result.flag,
            referenceText: result.referenceText,
          },
        });
      }
      await tx.labOrderItem.update({
        where: { id: item.id },
        data: {
          resultNotes: dto.resultNotes?.trim() || null,
          validatedAt: new Date(),
          validatedByUserId: actorId,
        },
      });
      await this.audit.log(
        {
          userId: actorId,
          action: 'UPDATE',
          entity: 'LabOrder',
          entityId: orderId,
          oldData: { itemId: item.id, results: previousResults },
          newData: {
            itemId: item.id,
            correctionReason: reason,
            results: normalized,
          },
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
    dto: CancelLabOrderDto,
    user?: AuthUser,
  ) {
    const order = await this.loadOrder(clinicId, id);
    if (order.status === LabOrderStatus.COMPLETED) {
      throw new BadRequestException('No se puede anular una orden completada');
    }
    if (order.status === LabOrderStatus.CANCELLED) {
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

    await this.prisma.labOrder.update({
      where: { id },
      data: {
        status: LabOrderStatus.CANCELLED,
        cancelledAt: new Date(),
        cancelledByUserId: actorId,
        cancelReason: reason,
      },
    });
    await this.audit.log({
      userId: actorId,
      action: 'CANCEL',
      entity: 'LabOrder',
      entityId: id,
      oldData: { status: order.status },
      newData: { status: LabOrderStatus.CANCELLED, reason },
    });
    const updated = await this.loadOrder(clinicId, id);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  async deliver(
    clinicId: string,
    actorId: string,
    id: string,
    dto: DeliverLabOrderDto,
    user?: AuthUser,
  ) {
    const order = await this.loadOrder(clinicId, id);
    if (order.status !== LabOrderStatus.COMPLETED) {
      throw new BadRequestException(
        'Solo se pueden entregar resultados de órdenes completadas',
      );
    }
    await this.prisma.labOrder.update({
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
      entity: 'LabOrder',
      entityId: id,
      newData: { delivered: true, method: dto.method?.trim() || 'PRINT' },
    });
    const updated = await this.loadOrder(clinicId, id);
    return { success: true, data: this.sanitizeOrder(updated, user) };
  }

  // ─── Catálogo de exámenes ────────────────────────────────────────────

  async examTypes(clinicId: string, includeInactive = false) {
    const data = await this.prisma.labExamType.findMany({
      where: {
        clinicId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: EXAM_INCLUDE,
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    return { success: true, data };
  }

  private async generateUniqueExamCode(clinicId: string, tx?: Prisma.TransactionClient) {
    const client = tx ?? this.prisma;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const code = generateLabExamCode();
      const existing = await client.labExamType.findFirst({
        where: { clinicId, code },
        select: { id: true },
      });
      if (!existing) return code;
    }
    throw new ConflictException('No se pudo generar un código de examen único');
  }

  private async generateUniqueLabServiceCode(
    clinicId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? this.prisma;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const code = generateServiceCode(ServiceArea.LABORATORY);
      const existing = await client.serviceCatalogItem.findFirst({
        where: { clinicId, code },
        select: { id: true },
      });
      if (!existing) return code;
    }
    throw new ConflictException('No se pudo generar un código de servicio único');
  }

  private normalizeAnalytes(dto: CreateLabExamTypeDto) {
    return dto.analytes.map((analyte, index) => ({
      code: analyte.code.trim(),
      name: analyte.name.trim(),
      unit: analyte.unit?.trim() || null,
      valueType: analyte.valueType ?? LabValueType.NUMBER,
      options: analyte.options?.length ? analyte.options : undefined,
      referenceMin: analyte.referenceMin ?? null,
      referenceMax: analyte.referenceMax ?? null,
      referenceText: analyte.referenceText?.trim() || null,
      criticalMin: analyte.criticalMin ?? null,
      criticalMax: analyte.criticalMax ?? null,
      sortOrder: analyte.sortOrder ?? index,
    }));
  }

  private normalizeSupplies(supplies: LabExamSupplyDto[]) {
    const seen = new Set<string>();
    return supplies.map((supply) => {
      const productId = supply.productId.trim();
      if (!productId) {
        throw new BadRequestException('El insumo es obligatorio');
      }
      if (seen.has(productId)) {
        throw new BadRequestException('No se puede repetir un insumo en el examen');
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

  async createExamType(
    clinicId: string,
    actorId: string,
    dto: CreateLabExamTypeDto,
  ) {
    if (!isValidLoinc(dto.loincCode)) {
      throw new BadRequestException('El código LOINC no tiene el formato esperado');
    }
    const analyteCodes = dto.analytes.map((analyte) => analyte.code.trim());
    if (new Set(analyteCodes).size !== analyteCodes.length) {
      throw new BadRequestException('No se puede repetir el código de un analito');
    }
    const supplies = this.normalizeSupplies(dto.supplies ?? []);
    await this.validateSupplyProducts(clinicId, supplies);

    const created = await this.prisma.$transaction(async (tx) => {
      const examCode = await this.generateUniqueExamCode(clinicId, tx);
      const serviceCode = await this.generateUniqueLabServiceCode(clinicId, tx);
      const serviceItem = await tx.serviceCatalogItem.create({
        data: {
          clinicId,
          code: serviceCode,
          area: ServiceArea.LABORATORY,
          name: dto.name.trim(),
          description: dto.category?.trim() || null,
          price: dto.price,
          isActive: true,
        },
      });
      return tx.labExamType.create({
        data: {
          clinicId,
          code: examCode,
          loincCode: dto.loincCode?.trim() || null,
          name: dto.name.trim(),
          category: dto.category?.trim() || null,
          sampleType: dto.sampleType?.trim() || null,
          method: dto.method?.trim() || null,
          price: dto.price,
          turnaroundHours: dto.turnaroundHours ?? null,
          requiresMedicalOrder: dto.requiresMedicalOrder ?? true,
          serviceCatalogItemId: serviceItem.id,
          analytes: { create: this.normalizeAnalytes(dto) },
          ...(supplies.length > 0 && { supplies: { create: supplies } }),
        },
        include: EXAM_INCLUDE,
      });
    });

    await this.audit.log({
      userId: actorId,
      action: 'CREATE',
      entity: 'LabExamType',
      entityId: created.id,
      newData: created,
    });
    return { success: true, data: created };
  }

  async updateExamType(
    clinicId: string,
    actorId: string,
    id: string,
    dto: UpdateLabExamTypeDto,
  ) {
    if (dto.loincCode !== undefined && !isValidLoinc(dto.loincCode)) {
      throw new BadRequestException('El código LOINC no tiene el formato esperado');
    }
    const existing = await this.prisma.labExamType.findFirst({
      where: { id, clinicId },
      include: EXAM_INCLUDE,
    });
    if (!existing) throw new NotFoundException('Examen de laboratorio no encontrado');

    if (dto.analytes) {
      const analyteCodes = dto.analytes.map((analyte) => analyte.code.trim());
      if (new Set(analyteCodes).size !== analyteCodes.length) {
        throw new BadRequestException('No se puede repetir el código de un analito');
      }
      const used = await this.prisma.labOrderItem.count({
        where: { examTypeId: id },
      });
      if (used > 0) {
        throw new ConflictException(
          'No se pueden modificar los analitos de un examen con órdenes registradas',
        );
      }
    }
    const supplies =
      dto.supplies !== undefined ? this.normalizeSupplies(dto.supplies) : null;
    if (supplies) {
      await this.validateSupplyProducts(clinicId, supplies);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.LabExamTypeUpdateInput = {};
      if (dto.name !== undefined) data.name = dto.name.trim();
      if (dto.loincCode !== undefined) data.loincCode = dto.loincCode?.trim() || null;
      if (dto.category !== undefined) data.category = dto.category?.trim() || null;
      if (dto.sampleType !== undefined) {
        data.sampleType = dto.sampleType?.trim() || null;
      }
      if (dto.method !== undefined) data.method = dto.method?.trim() || null;
      if (dto.price !== undefined) data.price = dto.price;
      if (dto.turnaroundHours !== undefined) {
        data.turnaroundHours = dto.turnaroundHours;
      }
      if (dto.requiresMedicalOrder !== undefined) {
        data.requiresMedicalOrder = dto.requiresMedicalOrder;
      }
      if (dto.analytes) {
        data.analytes = {
          deleteMany: {},
          create: this.normalizeAnalytes(dto as CreateLabExamTypeDto),
        };
      }
      if (supplies) {
        data.supplies = {
          deleteMany: {},
          create: supplies,
        };
      }

      await tx.labExamType.update({ where: { id }, data });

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
        const serviceCode = await this.generateUniqueLabServiceCode(clinicId, tx);
        const serviceItem = await tx.serviceCatalogItem.create({
          data: {
            clinicId,
            code: serviceCode,
            area: ServiceArea.LABORATORY,
            name: dto.name?.trim() || existing.name,
            description: dto.category?.trim() || existing.category,
            price: dto.price ?? existing.price,
          },
        });
        serviceItemId = serviceItem.id;
        await tx.labExamType.update({
          where: { id },
          data: { serviceCatalogItemId: serviceItemId },
        });
      }

      return tx.labExamType.findFirstOrThrow({
        where: { id },
        include: EXAM_INCLUDE,
      });
    });

    await this.audit.log({
      userId: actorId,
      action: 'UPDATE',
      entity: 'LabExamType',
      entityId: id,
      oldData: existing,
      newData: updated,
    });
    return { success: true, data: updated };
  }

  async labExamImportTemplate(): Promise<Buffer> {
    return buildExcelTemplate({
      sheetName: 'Exámenes',
      columns: LAB_IMPORT_COLUMNS,
      sampleRows: [
        [
          'EJEMPLO: Hemograma completo',
          'Hematología',
          'SANGRE_ENTERA',
          'Automatizado',
          '80',
          '4',
          'Sí',
          '',
        ],
        [
          'EJEMPLO: Glucosa en ayunas',
          'Química sanguínea',
          'SUERO',
          'Enzimático',
          '35',
          '2',
          'No',
          '',
        ],
      ],
      instructions: [
        'Completa una fila por examen. Las filas que comienzan con "EJEMPLO:" se ignoran automáticamente.',
        'Columnas obligatorias: Nombre y Precio (Bs).',
        'Categoría, Tipo de muestra, Método, Tiempo de entrega (horas), Requiere orden médica y Código LOINC son opcionales.',
        'Requiere orden médica acepta Sí o No. Si se deja vacío, se asume Sí.',
        'Si el examen ya existe (mismo nombre, sin distinguir mayúsculas), se actualizan sus datos básicos sin borrar analitos ni insumos.',
        'Los exámenes nuevos se crean con un analito genérico "Resultado" (texto) para poder usarse de inmediato; puedes editar sus analitos desde Administración antes de registrar órdenes.',
        'El precio puede escribirse como 80, 80.50 o 1.234,56.',
        'Usa el formato .xlsx. No cambies los nombres de las columnas de la primera hoja.',
      ],
    });
  }

  async importExamTypes(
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
      !hasColumn(sheet, 'Nombre', 'Examen', 'Prueba') ||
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

    const existing = await this.prisma.labExamType.findMany({
      where: { clinicId },
      select: { id: true, name: true },
    });
    const existingByName = new Map(
      existing.map((exam) => [exam.name.trim().toLowerCase(), exam]),
    );
    const seenNames = new Set<string>();

    for (const row of sheet.rows) {
      const rawName = cellValue(row, 'Nombre', 'Examen', 'Prueba');
      if (/^ejemplo\b/i.test(rawName)) continue;
      totalRows += 1;
      try {
        const name = rawName.trim();
        if (!name) throw new Error('El nombre del examen es obligatorio');
        const key = name.toLowerCase();
        if (seenNames.has(key)) {
          throw new Error('El examen está repetido en el archivo');
        }
        seenNames.add(key);

        const price = parseNumber(
          cellValue(row, 'Precio (Bs)', 'Precio', 'Costo'),
        );
        if (price === null || price < 0) {
          throw new Error('El precio debe ser un número mayor o igual a 0');
        }
        const category =
          cellValue(row, 'Categoría', 'Categoria', 'Área', 'Area', 'Grupo') ||
          undefined;
        const sampleType =
          cellValue(
            row,
            'Tipo de muestra',
            'Muestra',
            'Tipo muestra',
          ) || undefined;
        const method =
          cellValue(row, 'Método', 'Metodo', 'Técnica', 'Tecnica') || undefined;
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
        const loincCode =
          cellValue(row, 'Código LOINC', 'Codigo LOINC', 'LOINC') || undefined;
        if (loincCode && !isValidLoinc(loincCode)) {
          throw new Error(
            `Código LOINC inválido: "${loincCode}" (formato esperado: 12345-6)`,
          );
        }

        const current = existingByName.get(key);
        if (current) {
          await this.updateExamType(clinicId, actorId, current.id, {
            name,
            category,
            sampleType,
            method,
            price,
            turnaroundHours: turnaroundHours ?? undefined,
            requiresMedicalOrder,
            loincCode,
          });
          updated += 1;
        } else {
          const result = await this.createExamType(clinicId, actorId, {
            name,
            category,
            sampleType,
            method,
            price,
            turnaroundHours: turnaroundHours ?? undefined,
            requiresMedicalOrder: requiresMedicalOrder ?? true,
            loincCode,
            analytes: [
              {
                code: 'RES',
                name: 'Resultado',
                valueType: LabValueType.TEXT,
                sortOrder: 0,
              },
            ],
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

  async setExamTypeActive(
    clinicId: string,
    actorId: string,
    id: string,
    isActive: boolean,
  ) {
    const existing = await this.prisma.labExamType.findFirst({
      where: { id, clinicId },
      include: EXAM_INCLUDE,
    });
    if (!existing) throw new NotFoundException('Examen de laboratorio no encontrado');
    const updated = await this.prisma.$transaction(async (tx) => {
      const exam = await tx.labExamType.update({
        where: { id },
        data: { isActive },
        include: EXAM_INCLUDE,
      });
      if (existing.serviceCatalogItemId) {
        await tx.serviceCatalogItem.update({
          where: { id: existing.serviceCatalogItemId },
          data: { isActive },
        });
      }
      return exam;
    });
    await this.audit.log({
      userId: actorId,
      action: isActive ? 'UPDATE' : 'DEACTIVATE',
      entity: 'LabExamType',
      entityId: id,
      newData: { isActive },
    });
    return { success: true, data: updated };
  }
}
