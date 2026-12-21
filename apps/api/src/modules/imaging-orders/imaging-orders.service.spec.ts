import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ImagingOrdersService } from './imaging-orders.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';
import { StorageService } from '../../shared/storage/storage.service';
import { ServiceOrdersService } from '../service-orders/service-orders.service';
import { NotificationsService } from '../notifications/notifications.service';
import { InventoryService } from '../inventory/inventory.service';
import {
  ImagingModality,
  ImagingOrderItemStatus,
  ImagingOrderSource,
  ImagingOrderStatus,
} from '@poli-erp/database';

const mockPrisma = {
  patient: { findFirst: jest.fn() },
  medicalRecord: { findFirst: jest.fn() },
  appointment: { findFirst: jest.fn() },
  imagingStudyType: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
  },
  serviceCatalogItem: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
  product: { findMany: jest.fn() },
  imagingOrder: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    groupBy: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  imagingOrderItem: {
    findMany: jest.fn(),
    update: jest.fn(),
  },
  imagingOrderItemCorrection: { create: jest.fn() },
  imagingStudyAttachment: {
    findFirst: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockAudit = { log: jest.fn().mockResolvedValue(undefined) };
const mockSequences = {
  nextNumber: jest.fn().mockResolvedValue('IMG-2026-000001'),
};
const mockServiceOrders = {
  createFromImagingOrder: jest.fn().mockResolvedValue({ success: true }),
};
const mockNotifications = {
  onImagingOrderCompleted: jest.fn().mockResolvedValue(undefined),
};
const mockInventory = {
  consumeForReference: jest.fn().mockResolvedValue([]),
};
const mockConfig = {
  get: jest.fn().mockReturnValue('10'),
};
const mockStorage = {
  buildKey: jest.fn().mockReturnValue('clinic/patient/file.png'),
  save: jest.fn().mockResolvedValue(undefined),
  read: jest.fn().mockResolvedValue(Buffer.from('file')),
  delete: jest.fn().mockResolvedValue(undefined),
};

const imagingUser = {
  id: 'user-img',
  email: 'imagenologia@test.local',
  role: 'IMAGING',
  clinicId: 'clinic-1',
  permissions: [],
};

const adminUser = {
  id: 'user-admin',
  email: 'admin@test.local',
  role: 'ADMIN',
  clinicId: 'clinic-1',
  permissions: [],
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function baseOrder(overrides: Record<string, unknown> = {}): any {
  return {
    id: 'img-1',
    clinicId: 'clinic-1',
    orderNumber: 'IMG-2026-000001',
    source: ImagingOrderSource.DIRECT,
    priority: 'ROUTINE',
    patientId: 'patient-1',
    status: ImagingOrderStatus.REQUESTED,
    createdAt: new Date(),
    updatedAt: new Date(),
    serviceOrder: {
      id: 'so-1',
      orderNumber: 'OS-2026-000001',
      status: 'PARTIALLY_PAID',
      subtotal: '180',
      patientPayable: '180',
      paidAmount: '50',
      balance: '130',
    },
    patient: {
      id: 'patient-1',
      firstName: 'Ana',
      lastName: 'Pérez',
      dni: '123456',
    },
    items: [
      {
        id: 'item-1',
        imagingOrderId: 'img-1',
        studyTypeId: 'study-1',
        studyCode: 'EST-US001',
        studyName: 'Ecografía abdominal',
        modality: ImagingModality.ULTRASOUND,
        bodyPart: 'Abdomen',
        unitPrice: '180',
        status: ImagingOrderItemStatus.PENDING,
        technique: null,
        findings: null,
        impression: null,
        recommendation: null,
        reportNotes: null,
        externalStudyUrl: null,
        corrections: [],
        attachments: [],
        studyType: {
          id: 'study-1',
          name: 'Ecografía abdominal',
          requiresMedicalOrder: false,
          requiresContrast: false,
          requiresPregnancyCheck: false,
          supplies: [],
        },
      },
    ],
    ...overrides,
  };
}

describe('ImagingOrdersService', () => {
  let service: ImagingOrdersService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSequences.nextNumber.mockResolvedValue('IMG-2026-000001');
    mockServiceOrders.createFromImagingOrder.mockResolvedValue({ success: true });
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) =>
        callback(mockPrisma),
    );
    mockPrisma.imagingOrder.update.mockResolvedValue({});
    mockPrisma.imagingOrderItem.update.mockResolvedValue({});
    mockPrisma.imagingOrderItemCorrection.create.mockResolvedValue({});
    mockPrisma.serviceCatalogItem.create.mockResolvedValue({ id: 'svc-1' });

    service = new ImagingOrdersService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
      mockSequences as unknown as DocumentSequenceService,
      mockServiceOrders as unknown as ServiceOrdersService,
      mockNotifications as unknown as NotificationsService,
      mockInventory as unknown as InventoryService,
      mockConfig as unknown as ConfigService,
      mockStorage as unknown as StorageService,
    );
  });

  it('bloquea estudios que requieren orden médica en solicitud directa', async () => {
    mockPrisma.patient.findFirst.mockResolvedValue({ id: 'patient-1' });
    mockPrisma.imagingStudyType.findMany.mockResolvedValue([
      {
        id: 'study-1',
        code: 'EST-CT001',
        name: 'Tomografía de cráneo',
        requiresMedicalOrder: true,
        price: 450,
        serviceCatalogItem: { price: 450 },
      },
    ]);

    await expect(
      service.create(
        'clinic-1',
        'user-admin',
        {
          source: ImagingOrderSource.DIRECT,
          patientId: 'patient-1',
          items: [{ studyTypeId: 'study-1' }],
        },
        adminUser,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.imagingOrder.create).not.toHaveBeenCalled();
  });

  it('crea orden directa, congela precio y genera orden de servicio', async () => {
    mockPrisma.patient.findFirst.mockResolvedValue({ id: 'patient-1' });
    mockPrisma.imagingStudyType.findMany.mockResolvedValue([
      {
        id: 'study-1',
        code: 'EST-US001',
        name: 'Ecografía abdominal',
        modality: ImagingModality.ULTRASOUND,
        bodyPart: 'Abdomen',
        requiresMedicalOrder: false,
        price: 180,
        serviceCatalogItem: { price: 200 },
      },
    ]);
    const created = baseOrder({
      items: [{ ...baseOrder().items[0], unitPrice: '200' }],
    });
    mockPrisma.imagingOrder.create.mockResolvedValue(created);
    mockPrisma.imagingOrder.findFirst.mockResolvedValue(created);

    const result = await service.create(
      'clinic-1',
      'user-admin',
      {
        source: ImagingOrderSource.DIRECT,
        patientId: 'patient-1',
        items: [{ studyTypeId: 'study-1' }],
      },
      adminUser,
    );

    const createCall = mockPrisma.imagingOrder.create.mock.calls[0][0];
    expect(createCall.data.orderNumber).toBe('IMG-2026-000001');
    expect(createCall.data.items.create[0].unitPrice).toBe(200);
    expect(mockServiceOrders.createFromImagingOrder).toHaveBeenCalledWith(
      'clinic-1',
      'user-admin',
      'img-1',
    );
    expect(result.data.orderNumber).toBe('IMG-2026-000001');
  });

  it('impide realizar estudio sin adelanto', async () => {
    const order = baseOrder({
      serviceOrder: {
        id: 'so-1',
        orderNumber: 'OS-2026-000001',
        status: 'PENDING_PAYMENT',
        subtotal: '180',
        patientPayable: '180',
        paidAmount: '0',
        balance: '180',
      },
    });
    mockPrisma.imagingOrder.findFirst.mockResolvedValue(order);

    await expect(
      service.acquireItem(
        'clinic-1',
        'user-img',
        'img-1',
        'item-1',
        {},
        imagingUser,
      ),
    ).rejects.toThrow(ConflictException);
    expect(mockInventory.consumeForReference).not.toHaveBeenCalled();
    expect(mockPrisma.imagingOrderItem.update).not.toHaveBeenCalled();
  });

  it('exige checklist de seguridad para contraste y embarazo', async () => {
    const order = baseOrder();
    order.items[0].studyType = {
      ...order.items[0].studyType,
      requiresContrast: true,
      requiresPregnancyCheck: true,
    };
    mockPrisma.imagingOrder.findFirst.mockResolvedValue(order);

    await expect(
      service.acquireItem(
        'clinic-1',
        'user-img',
        'img-1',
        'item-1',
        { safetyChecklist: { pregnancyScreened: true } },
        imagingUser,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.imagingOrderItem.update).not.toHaveBeenCalled();
  });

  it('realiza estudio con adelanto, consume insumos y pasa a IN_PROGRESS', async () => {
    const order = baseOrder();
    order.items[0].studyType = {
      ...order.items[0].studyType,
      supplies: [
        {
          productId: 'product-1',
          quantity: 2,
          product: { name: 'Medio de contraste' },
        },
      ],
    };
    const updatedOrder = baseOrder({
      status: ImagingOrderStatus.IN_PROGRESS,
      items: [
        {
          ...order.items[0],
          status: ImagingOrderItemStatus.ACQUIRED,
          performedAt: new Date(),
        },
      ],
    });
    mockPrisma.imagingOrder.findFirst
      .mockResolvedValueOnce(order)
      .mockResolvedValueOnce(updatedOrder);

    const result = await service.acquireItem(
      'clinic-1',
      'user-img',
      'img-1',
      'item-1',
      {
        notes: 'Estudio realizado sin complicaciones',
        safetyChecklist: {
          pregnancyScreened: false,
          allergiesReviewed: false,
          consentSigned: false,
          contrastAdministered: false,
        },
      },
      imagingUser,
    );

    expect(mockInventory.consumeForReference).toHaveBeenCalledWith(
      mockPrisma,
      'clinic-1',
      'user-img',
      [
        {
          productId: 'product-1',
          quantity: 2,
          reason: 'Consumo de imagenología IMG-2026-000001: Medio de contraste',
          reference: 'IMG:IMG-2026-000001',
        },
      ],
    );
    const itemUpdate = mockPrisma.imagingOrderItem.update.mock.calls[0][0];
    expect(itemUpdate.data.status).toBe(ImagingOrderItemStatus.ACQUIRED);
    expect(mockPrisma.imagingOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: ImagingOrderStatus.IN_PROGRESS },
      }),
    );
    expect(result.data.status).toBe(ImagingOrderStatus.IN_PROGRESS);
  });

  it('bloquea validación si faltan campos del informe', async () => {
    const order = baseOrder({
      status: ImagingOrderStatus.IN_PROGRESS,
      items: [
        {
          id: 'item-1',
          studyName: 'Ecografía abdominal',
          status: ImagingOrderItemStatus.ACQUIRED,
          technique: 'Técnica',
          findings: '',
          impression: 'Impresión',
        },
      ],
    });
    mockPrisma.imagingOrder.findFirst.mockResolvedValue(order);

    await expect(
      service.validate('clinic-1', 'user-img', 'img-1', {}, imagingUser),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.imagingOrder.update).not.toHaveBeenCalled();
  });

  it('valida informe, completa la orden y notifica al médico', async () => {
    const order = baseOrder({
      status: ImagingOrderStatus.IN_PROGRESS,
      items: [
        {
          id: 'item-1',
          studyName: 'Ecografía abdominal',
          status: ImagingOrderItemStatus.ACQUIRED,
          technique: 'Técnica',
          findings: 'Hallazgos',
          impression: 'Impresión',
        },
      ],
    });
    const completed = baseOrder({
      status: ImagingOrderStatus.COMPLETED,
      validatedAt: new Date(),
      items: [
        {
          ...order.items[0],
          status: ImagingOrderItemStatus.VALIDATED,
          validatedAt: new Date(),
        },
      ],
    });
    mockPrisma.imagingOrder.findFirst
      .mockResolvedValueOnce(order)
      .mockResolvedValueOnce(completed);
    mockPrisma.imagingOrderItem.findMany.mockResolvedValue([
      { status: ImagingOrderItemStatus.VALIDATED },
    ]);

    const result = await service.validate(
      'clinic-1',
      'user-img',
      'img-1',
      {},
      imagingUser,
    );

    expect(mockPrisma.imagingOrderItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: ImagingOrderItemStatus.VALIDATED,
          validatedByUserId: 'user-img',
        }),
      }),
    );
    expect(mockPrisma.imagingOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: ImagingOrderStatus.COMPLETED,
        }),
      }),
    );
    expect(mockNotifications.onImagingOrderCompleted).toHaveBeenCalledWith('img-1');
    expect(result.data.status).toBe(ImagingOrderStatus.COMPLETED);
  });

  it('registra corrección de informe con motivo y snapshot anterior', async () => {
    const order = baseOrder({
      status: ImagingOrderStatus.COMPLETED,
      items: [
        {
          ...baseOrder().items[0],
          status: ImagingOrderItemStatus.VALIDATED,
          technique: 'Técnica anterior',
          findings: 'Hallazgos anteriores',
          impression: 'Impresión anterior',
          recommendation: null,
          reportNotes: null,
          externalStudyUrl: null,
        },
      ],
    });
    const updated = baseOrder({
      status: ImagingOrderStatus.COMPLETED,
      items: [
        {
          ...order.items[0],
          technique: 'Técnica corregida',
          findings: 'Hallazgos corregidos',
          impression: 'Impresión corregida',
        },
      ],
    });
    mockPrisma.imagingOrder.findFirst
      .mockResolvedValueOnce(order)
      .mockResolvedValueOnce(updated);

    const result = await service.correctItemReport(
      'clinic-1',
      'user-img',
      'img-1',
      'item-1',
      {
        reason: 'Corrección de lateralidad',
        technique: 'Técnica corregida',
        findings: 'Hallazgos corregidos',
        impression: 'Impresión corregida',
      },
      imagingUser,
    );

    expect(mockPrisma.imagingOrderItemCorrection.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          reason: 'Corrección de lateralidad',
          previousReport: expect.objectContaining({
            technique: 'Técnica anterior',
            findings: 'Hallazgos anteriores',
            impression: 'Impresión anterior',
          }),
        }),
      }),
    );
    expect(result.data.items[0].technique).toBe('Técnica corregida');
  });

  it('crea tipo de estudio con código automático y servicio de imagenología', async () => {
    mockPrisma.imagingStudyType.findFirst.mockResolvedValue(null);
    mockPrisma.serviceCatalogItem.findFirst.mockResolvedValue(null);
    const created = {
      id: 'study-new',
      code: 'EST-ABC123',
      name: 'Ecografía de prueba',
      modality: ImagingModality.ULTRASOUND,
      price: '150',
    };
    mockPrisma.imagingStudyType.create.mockResolvedValue(created);

    const result = await service.createStudyType('clinic-1', 'user-admin', {
      name: 'Ecografía de prueba',
      modality: ImagingModality.ULTRASOUND,
      price: 150,
    });

    const serviceCreate = mockPrisma.serviceCatalogItem.create.mock.calls[0][0];
    expect(serviceCreate.data.area).toBe('IMAGING');
    expect(serviceCreate.data.code).toMatch(/^IMG-[A-HJ-NP-Z2-9]{6}$/);
    const studyCreate = mockPrisma.imagingStudyType.create.mock.calls[0][0];
    expect(studyCreate.data.code).toMatch(/^EST-[A-HJ-NP-Z2-9]{6}$/);
    expect(studyCreate.data.serviceCatalogItemId).toBe('svc-1');
    expect(result.data.id).toBe('study-new');
  });
});
