import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DocumentSequenceType,
  Prisma,
  ReceiptStatus,
  ServiceOrderSource,
  ServiceOrderStatus,
} from '@poli-erp/database';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';
import {
  CancelServiceOrderDto,
  CreateServiceOrderDto,
  CreateServiceOrderItemDto,
  OriginServiceOrderDto,
  ServiceOrderQueryDto,
} from './dto/service-order.dto';

interface ResolvedItem {
  serviceCatalogItemId: string | null;
  productId: string | null;
  labExamTypeId: string | null;
  imagingStudyTypeId: string | null;
  description: string;
  quantity: number;
  unitPrice: Prisma.Decimal;
  discount: Prisma.Decimal;
  total: Prisma.Decimal;
}

interface OrderLinks {
  appointmentId?: string | null;
  medicalRecordId?: string | null;
  labOrderId?: string | null;
  imagingOrderId?: string | null;
  prescriptionId?: string | null;
}

const decimal = (value: number | string | Prisma.Decimal): Prisma.Decimal =>
  value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);

const money = (value: Prisma.Decimal): Prisma.Decimal =>
  value.toDecimalPlaces(2);

@Injectable()
export class ServiceOrdersService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private sequences: DocumentSequenceService,
  ) {}

  async findAll(clinicId: string, query: ServiceOrderQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ServiceOrderWhereInput = {
      clinicId,
      isActive: true,
      ...(query.patientId && { patientId: query.patientId }),
      ...(query.status && { status: query.status }),
      ...(query.source && { source: query.source }),
      ...(query.search && {
        OR: [
          { orderNumber: { contains: query.search, mode: 'insensitive' } },
          {
            patient: {
              firstName: { contains: query.search, mode: 'insensitive' },
            },
          },
          {
            patient: {
              lastName: { contains: query.search, mode: 'insensitive' },
            },
          },
          { patient: { dni: { contains: query.search } } },
        ],
      }),
      ...((query.startDate || query.endDate) && {
        createdAt: {
          ...(query.startDate && { gte: new Date(query.startDate) }),
          ...(query.endDate && { lte: new Date(query.endDate) }),
        },
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.serviceOrder.findMany({
        where,
        skip,
        take: limit,
        include: {
          patient: {
            select: { id: true, firstName: true, lastName: true, dni: true },
          },
          items: true,
          receipts: { select: { id: true, status: true, amount: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.serviceOrder.count({ where }),
    ]);

    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(clinicId: string, id: string) {
    const order = await this.prisma.serviceOrder.findFirst({
      where: { id, clinicId },
      include: {
        patient: true,
        appointment: {
          select: { id: true, dateTime: true, status: true },
        },
        medicalRecord: { select: { id: true, visitDate: true } },
        labOrder: { select: { id: true, status: true } },
        imagingOrder: { select: { id: true, orderNumber: true, status: true } },
        prescription: { select: { id: true, status: true } },
        createdBy: {
          select: { id: true, firstName: true, lastName: true },
        },
        items: {
          include: {
            serviceCatalogItem: true,
            product: true,
            labExamType: true,
            imagingStudyType: true,
          },
        },
        receipts: { orderBy: { issuedAt: 'desc' } },
      },
    });
    if (!order) throw new NotFoundException('Orden de servicio no encontrada');
    return { success: true, data: order };
  }

  async create(clinicId: string, userId: string, dto: CreateServiceOrderDto) {
    await this.assertPatient(clinicId, dto.patientId);

    const existing = await this.findExistingByLinks(clinicId, {
      appointmentId: dto.appointmentId,
      medicalRecordId: dto.medicalRecordId,
      labOrderId: dto.labOrderId,
      imagingOrderId: dto.imagingOrderId,
      prescriptionId: dto.prescriptionId,
    });
    if (existing) {
      throw new ConflictException(
        'Ya existe una orden de servicio vinculada a este origen',
      );
    }

    await this.assertLinks(clinicId, dto.patientId, {
      appointmentId: dto.appointmentId,
      medicalRecordId: dto.medicalRecordId,
      labOrderId: dto.labOrderId,
      imagingOrderId: dto.imagingOrderId,
      prescriptionId: dto.prescriptionId,
    });

    const items = await this.resolveItems(clinicId, dto.items);
    const insuranceCovered =
      dto.insuranceCovered ??
      Number(
        await this.resolveInsuranceCoverage(
          clinicId,
          dto.patientId,
          this.subtotalOf(items),
        ),
      );

    const created = await this.createOrder({
      clinicId,
      userId,
      patientId: dto.patientId,
      source: dto.source ?? ServiceOrderSource.DIRECT_SALE,
      items,
      discount: dto.discount ?? 0,
      insuranceCovered,
      notes: dto.notes,
      links: {
        appointmentId: dto.appointmentId,
        medicalRecordId: dto.medicalRecordId,
        labOrderId: dto.labOrderId,
        imagingOrderId: dto.imagingOrderId,
        prescriptionId: dto.prescriptionId,
      },
    });

    return { success: true, data: created };
  }

  async createFromAppointment(
    clinicId: string,
    userId: string,
    appointmentId: string,
    dto: OriginServiceOrderDto = {},
  ) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, clinicId },
      include: {
        patient: true,
        specialty: true,
        medicalRecord: { select: { id: true } },
      },
    });
    if (!appointment) throw new NotFoundException('Cita no encontrada');

    const existing = await this.findExistingByLinks(clinicId, {
      appointmentId,
    });
    if (existing) return { success: true, data: existing };

    let items: ResolvedItem[];
    if (dto.items?.length) {
      items = await this.resolveItems(clinicId, dto.items);
    } else {
      const catalogItem = dto.serviceCatalogItemId
        ? await this.prisma.serviceCatalogItem.findFirst({
            where: {
              id: dto.serviceCatalogItemId,
              clinicId,
              isActive: true,
            },
          })
        : await this.prisma.serviceCatalogItem.findFirst({
            where: { clinicId, isActive: true },
            orderBy: { name: 'asc' },
          });

      if (!catalogItem) {
        throw new BadRequestException(
          'No hay catálogo de servicios activo para generar la orden',
        );
      }

      items = [
        {
          serviceCatalogItemId: catalogItem.id,
          productId: null,
          labExamTypeId: null,
          imagingStudyTypeId: null,
          description: catalogItem.name,
          quantity: 1,
          unitPrice: money(decimal(catalogItem.price)),
          discount: decimal(0),
          total: money(decimal(catalogItem.price)),
        },
      ];
    }

    const subtotal = this.subtotalOf(items);
    const insuranceCovered =
      dto.insuranceCovered ??
      Number(
        await this.resolveInsuranceCoverage(
          clinicId,
          appointment.patientId,
          subtotal,
        ),
      );

    const created = await this.createOrder({
      clinicId,
      userId,
      patientId: appointment.patientId,
      source: ServiceOrderSource.APPOINTMENT,
      items,
      discount: dto.discount ?? 0,
      insuranceCovered,
      notes: dto.notes ?? appointment.reason ?? undefined,
      links: {
        appointmentId,
        medicalRecordId: appointment.medicalRecord?.id,
      },
    });

    return { success: true, data: created };
  }

  async createFromLabOrder(
    clinicId: string,
    userId: string,
    labOrderId: string,
    dto: OriginServiceOrderDto = {},
  ) {
    const labOrder = await this.prisma.labOrder.findFirst({
      where: { id: labOrderId, clinicId },
      include: {
        patient: true,
        items: { include: { examType: true } },
        medicalRecord: { select: { id: true } },
      },
    });
    if (!labOrder) throw new NotFoundException('Orden de laboratorio no encontrada');

    const existing = await this.findExistingByLinks(clinicId, { labOrderId });
    if (existing) return { success: true, data: existing };

    if (labOrder.items.length === 0) {
      throw new BadRequestException('La orden de laboratorio no tiene exámenes');
    }

    const items: ResolvedItem[] = labOrder.items.map((item) => {
      const unitPrice = money(decimal(item.unitPrice));
      return {
        serviceCatalogItemId: item.examType.serviceCatalogItemId ?? null,
        productId: null,
        labExamTypeId: item.examTypeId,
        imagingStudyTypeId: null,
        description: item.examName || item.examType.name,
        quantity: 1,
        unitPrice,
        discount: decimal(0),
        total: unitPrice,
      };
    });

    const subtotal = this.subtotalOf(items);
    const insuranceCovered =
      dto.insuranceCovered ??
      Number(
        await this.resolveInsuranceCoverage(
          clinicId,
          labOrder.patientId,
          subtotal,
        ),
      );

    const created = await this.createOrder({
      clinicId,
      userId,
      patientId: labOrder.patientId,
      source: ServiceOrderSource.LAB_ORDER,
      items,
      discount: dto.discount ?? 0,
      insuranceCovered,
      notes: dto.notes ?? labOrder.notes ?? undefined,
      links: {
        labOrderId,
        medicalRecordId: labOrder.medicalRecord?.id,
      },
    });

    return { success: true, data: created };
  }

  async createFromImagingOrder(
    clinicId: string,
    userId: string,
    imagingOrderId: string,
    dto: OriginServiceOrderDto = {},
  ) {
    const imagingOrder = await this.prisma.imagingOrder.findFirst({
      where: { id: imagingOrderId, clinicId },
      include: {
        patient: true,
        items: { include: { studyType: true } },
        medicalRecord: { select: { id: true } },
      },
    });
    if (!imagingOrder) {
      throw new NotFoundException('Orden de imagenología no encontrada');
    }

    const existing = await this.findExistingByLinks(clinicId, { imagingOrderId });
    if (existing) return { success: true, data: existing };

    if (imagingOrder.items.length === 0) {
      throw new BadRequestException('La orden de imagenología no tiene estudios');
    }

    const items: ResolvedItem[] = imagingOrder.items.map((item) => {
      const unitPrice = money(decimal(item.unitPrice));
      return {
        serviceCatalogItemId: item.studyType.serviceCatalogItemId ?? null,
        productId: null,
        labExamTypeId: null,
        imagingStudyTypeId: item.studyTypeId,
        description: item.studyName || item.studyType.name,
        quantity: 1,
        unitPrice,
        discount: decimal(0),
        total: unitPrice,
      };
    });

    const subtotal = this.subtotalOf(items);
    const insuranceCovered =
      dto.insuranceCovered ??
      Number(
        await this.resolveInsuranceCoverage(
          clinicId,
          imagingOrder.patientId,
          subtotal,
        ),
      );

    const created = await this.createOrder({
      clinicId,
      userId,
      patientId: imagingOrder.patientId,
      source: ServiceOrderSource.IMAGING_ORDER,
      items,
      discount: dto.discount ?? 0,
      insuranceCovered,
      notes: dto.notes ?? imagingOrder.notes ?? undefined,
      links: {
        imagingOrderId,
        medicalRecordId: imagingOrder.medicalRecord?.id,
      },
    });

    return { success: true, data: created };
  }

  async createFromPrescription(
    clinicId: string,
    userId: string,
    prescriptionId: string,
    dto: OriginServiceOrderDto = {},
  ) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id: prescriptionId, medicalRecord: { clinicId } },
      include: {
        patient: true,
        items: { include: { product: true } },
        medicalRecord: { select: { id: true } },
      },
    });
    if (!prescription) throw new NotFoundException('Receta no encontrada');

    const existing = await this.findExistingByLinks(clinicId, {
      prescriptionId,
    });
    if (existing) return { success: true, data: existing };

    if (prescription.items.length === 0) {
      throw new BadRequestException('La receta no tiene medicamentos');
    }

    const items: ResolvedItem[] = prescription.items.map((item) => {
      const unitPrice = item.product
        ? money(decimal(item.product.salePrice))
        : decimal(0);
      const quantity = item.quantity ?? 1;
      return {
        serviceCatalogItemId: null,
        productId: item.productId ?? null,
        labExamTypeId: null,
        imagingStudyTypeId: null,
        description: item.medicationName,
        quantity,
        unitPrice,
        discount: decimal(0),
        total: money(unitPrice.times(quantity)),
      };
    });

    const subtotal = this.subtotalOf(items);
    const insuranceCovered =
      dto.insuranceCovered ??
      Number(
        await this.resolveInsuranceCoverage(
          clinicId,
          prescription.patientId,
          subtotal,
        ),
      );

    const created = await this.createOrder({
      clinicId,
      userId,
      patientId: prescription.patientId,
      source: ServiceOrderSource.PRESCRIPTION,
      items,
      discount: dto.discount ?? 0,
      insuranceCovered,
      notes: dto.notes ?? prescription.notes ?? undefined,
      links: {
        prescriptionId,
        medicalRecordId: prescription.medicalRecord?.id,
      },
    });

    return { success: true, data: created };
  }

  async cancel(
    clinicId: string,
    userId: string,
    id: string,
    dto: CancelServiceOrderDto,
  ) {
    const order = await this.prisma.serviceOrder.findFirst({
      where: { id, clinicId },
      include: { receipts: true },
    });
    if (!order) throw new NotFoundException('Orden de servicio no encontrada');

    if (order.status === ServiceOrderStatus.CANCELLED) {
      throw new BadRequestException('La orden ya está cancelada');
    }
    if (
      order.status === ServiceOrderStatus.PAID ||
      decimal(order.paidAmount).gt(0) ||
      order.receipts.some((receipt) => receipt.status === ReceiptStatus.ISSUED)
    ) {
      throw new BadRequestException(
        'No se puede cancelar una orden pagada o con recibos emitidos',
      );
    }

    const updated = await this.prisma.serviceOrder.update({
      where: { id },
      data: {
        status: ServiceOrderStatus.CANCELLED,
        cancellationReason: dto.reason,
        cancelledAt: new Date(),
      },
    });

    await this.audit.log({
      userId,
      action: 'CANCEL',
      entity: 'ServiceOrder',
      entityId: id,
      oldData: order,
      newData: updated,
    });

    return { success: true, data: updated };
  }

  private async createOrder(input: {
    clinicId: string;
    userId: string;
    patientId: string;
    source: ServiceOrderSource;
    items: ResolvedItem[];
    discount: number;
    insuranceCovered: number;
    notes?: string;
    links: OrderLinks;
  }) {
    const subtotal = this.subtotalOf(input.items);
    const discount = money(decimal(input.discount));
    const insuranceCovered = money(decimal(input.insuranceCovered));
    let payable = subtotal.minus(discount).minus(insuranceCovered);
    if (payable.isNegative()) payable = decimal(0);
    payable = money(payable);

    const status = payable.isZero()
      ? ServiceOrderStatus.PAID
      : ServiceOrderStatus.PENDING_PAYMENT;

    return this.prisma.$transaction(async (tx) => {
      const orderNumber = await this.sequences.nextNumber(
        tx,
        input.clinicId,
        DocumentSequenceType.SERVICE_ORDER,
        'OS',
      );

      const order = await tx.serviceOrder.create({
        data: {
          clinicId: input.clinicId,
          patientId: input.patientId,
          createdById: input.userId,
          orderNumber,
          source: input.source,
          subtotal,
          discount,
          insuranceCovered,
          patientPayable: payable,
          paidAmount: decimal(0),
          balance: payable,
          status,
          notes: input.notes,
          appointmentId: input.links.appointmentId ?? null,
          medicalRecordId: input.links.medicalRecordId ?? null,
          labOrderId: input.links.labOrderId ?? null,
          imagingOrderId: input.links.imagingOrderId ?? null,
          prescriptionId: input.links.prescriptionId ?? null,
          items: {
            create: input.items.map((item) => ({
              serviceCatalogItemId: item.serviceCatalogItemId,
              productId: item.productId,
              labExamTypeId: item.labExamTypeId,
              imagingStudyTypeId: item.imagingStudyTypeId,
              description: item.description,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discount: item.discount,
              total: item.total,
            })),
          },
        },
        include: { items: true },
      });

      await this.audit.log(
        {
          userId: input.userId,
          action: 'CREATE',
          entity: 'ServiceOrder',
          entityId: order.id,
          newData: order,
        },
        tx,
      );

      return order;
    });
  }

  private async resolveItems(
    clinicId: string,
    items: CreateServiceOrderItemDto[],
  ): Promise<ResolvedItem[]> {
    if (!items?.length) {
      throw new BadRequestException('La orden debe tener al menos un ítem');
    }

    const resolved: ResolvedItem[] = [];

    for (const item of items) {
      let description = item.description?.trim();
      let unitPrice =
        item.unitPrice !== undefined ? money(decimal(item.unitPrice)) : null;
      let serviceCatalogItemId: string | null = null;
      let productId: string | null = null;
      let labExamTypeId: string | null = null;
      let imagingStudyTypeId: string | null = null;

      if (item.serviceCatalogItemId) {
        const catalogItem = await this.prisma.serviceCatalogItem.findFirst({
          where: { id: item.serviceCatalogItemId, clinicId, isActive: true },
        });
        if (!catalogItem) {
          throw new NotFoundException('Ítem de catálogo no encontrado');
        }
        serviceCatalogItemId = catalogItem.id;
        description ??= catalogItem.name;
        unitPrice ??= money(decimal(catalogItem.price));
      } else if (item.productId) {
        const product = await this.prisma.product.findFirst({
          where: { id: item.productId, clinicId, isActive: true },
        });
        if (!product) throw new NotFoundException('Producto no encontrado');
        productId = product.id;
        description ??= product.name;
        unitPrice ??= money(decimal(product.salePrice));
      } else if (item.labExamTypeId) {
        const examType = await this.prisma.labExamType.findFirst({
          where: { id: item.labExamTypeId, isActive: true },
        });
        if (!examType) throw new NotFoundException('Examen no encontrado');
        labExamTypeId = examType.id;
        description ??= examType.name;
        unitPrice ??= money(decimal(examType.price));
      } else if (item.imagingStudyTypeId) {
        const studyType = await this.prisma.imagingStudyType.findFirst({
          where: { id: item.imagingStudyTypeId, clinicId, isActive: true },
        });
        if (!studyType) throw new NotFoundException('Estudio de imagenología no encontrado');
        imagingStudyTypeId = studyType.id;
        description ??= studyType.name;
        unitPrice ??= money(decimal(studyType.price));
      }

      if (!description) {
        throw new BadRequestException(
          'Cada ítem requiere descripción, catálogo, producto o examen',
        );
      }
      if (unitPrice === null) {
        throw new BadRequestException(
          'Cada ítem requiere precio unitario o una referencia de catálogo',
        );
      }

      const discount = money(decimal(item.discount ?? 0));
      const total = money(unitPrice.times(item.quantity).minus(discount));
      if (total.isNegative()) {
        throw new BadRequestException(
          'El descuento del ítem no puede superar su valor',
        );
      }

      resolved.push({
        serviceCatalogItemId,
        productId,
        labExamTypeId,
        imagingStudyTypeId,
        description,
        quantity: item.quantity,
        unitPrice,
        discount,
        total,
      });
    }

    return resolved;
  }

  private subtotalOf(items: ResolvedItem[]): Prisma.Decimal {
    return money(
      items.reduce((sum, item) => sum.plus(item.total), decimal(0)),
    );
  }

  private async resolveInsuranceCoverage(
    clinicId: string,
    patientId: string,
    subtotal: Prisma.Decimal,
  ): Promise<Prisma.Decimal> {
    const now = new Date();
    const patientInsurance = await this.prisma.patientInsurance.findFirst({
      where: {
        patientId,
        isActive: true,
        validFrom: { lte: now },
        OR: [{ validTo: null }, { validTo: { gte: now } }],
        insuranceProvider: { clinicId, isActive: true },
      },
      include: {
        insuranceProvider: {
          include: {
            agreements: {
              where: {
                isActive: true,
                validFrom: { lte: now },
                OR: [{ validTo: null }, { validTo: { gte: now } }],
              },
              orderBy: { coveragePercent: 'desc' },
              take: 1,
            },
          },
        },
      },
    });

    const agreement = patientInsurance?.insuranceProvider.agreements[0];
    if (!agreement) return decimal(0);

    return money(
      subtotal.times(decimal(agreement.coveragePercent)).div(100),
    );
  }

  private async findExistingByLinks(clinicId: string, links: OrderLinks) {
    if (links.appointmentId) {
      const existing = await this.prisma.serviceOrder.findFirst({
        where: { clinicId, appointmentId: links.appointmentId },
      });
      if (existing) return existing;
    }
    if (links.labOrderId) {
      const existing = await this.prisma.serviceOrder.findFirst({
        where: { clinicId, labOrderId: links.labOrderId },
      });
      if (existing) return existing;
    }
    if (links.imagingOrderId) {
      const existing = await this.prisma.serviceOrder.findFirst({
        where: { clinicId, imagingOrderId: links.imagingOrderId },
      });
      if (existing) return existing;
    }
    if (links.prescriptionId) {
      const existing = await this.prisma.serviceOrder.findFirst({
        where: { clinicId, prescriptionId: links.prescriptionId },
      });
      if (existing) return existing;
    }
    return null;
  }

  private async assertLinks(
    clinicId: string,
    patientId: string,
    links: OrderLinks,
  ) {
    if (links.appointmentId) {
      const appointment = await this.prisma.appointment.findFirst({
        where: { id: links.appointmentId, clinicId },
        select: { patientId: true },
      });
      if (!appointment) throw new NotFoundException('Cita no encontrada');
      if (appointment.patientId !== patientId) {
        throw new BadRequestException('La cita no pertenece al paciente');
      }
    }

    if (links.medicalRecordId) {
      const record = await this.prisma.medicalRecord.findFirst({
        where: { id: links.medicalRecordId, clinicId, patientId },
        select: { id: true },
      });
      if (!record) {
        throw new NotFoundException('Historia clínica no encontrada');
      }
    }

    if (links.labOrderId) {
      const labOrder = await this.prisma.labOrder.findFirst({
        where: {
          id: links.labOrderId,
          clinicId,
          patientId,
        },
        select: { id: true },
      });
      if (!labOrder) {
        throw new NotFoundException('Orden de laboratorio no encontrada');
      }
    }

    if (links.imagingOrderId) {
      const imagingOrder = await this.prisma.imagingOrder.findFirst({
        where: {
          id: links.imagingOrderId,
          clinicId,
          patientId,
        },
        select: { id: true },
      });
      if (!imagingOrder) {
        throw new NotFoundException('Orden de imagenología no encontrada');
      }
    }

    if (links.prescriptionId) {
      const prescription = await this.prisma.prescription.findFirst({
        where: {
          id: links.prescriptionId,
          medicalRecord: { clinicId },
          patientId,
        },
        select: { id: true },
      });
      if (!prescription) throw new NotFoundException('Receta no encontrada');
    }
  }

  private async assertPatient(clinicId: string, patientId: string) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, clinicId, isActive: true },
      select: { id: true },
    });
    if (!patient) throw new NotFoundException('Paciente no encontrado');
  }
}
