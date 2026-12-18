import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { LabOrdersService } from './lab-orders.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';
import { ServiceOrdersService } from '../service-orders/service-orders.service';
import { NotificationsService } from '../notifications/notifications.service';
import { InventoryService } from '../inventory/inventory.service';
import {
  LabOrderSource,
  LabOrderStatus,
  LabValueType,
} from '@poli-erp/database';

const mockPrisma = {
  patient: { findFirst: jest.fn() },
  medicalRecord: { findFirst: jest.fn() },
  appointment: { findFirst: jest.fn() },
  labExamType: { findFirst: jest.fn(), findMany: jest.fn() },
  labOrder: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    groupBy: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  labOrderItem: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    update: jest.fn(),
  },
  labResult: {
    upsert: jest.fn(),
    deleteMany: jest.fn(),
    count: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockAudit = { log: jest.fn().mockResolvedValue(undefined) };
const mockSequences = {
  nextNumber: jest.fn().mockResolvedValue('LAB-2026-000001'),
};
const mockServiceOrders = {
  createFromLabOrder: jest.fn().mockResolvedValue({ success: true }),
};
const mockNotifications = {
  onLabOrderCompleted: jest.fn().mockResolvedValue(undefined),
};
const mockInventory = {
  consumeForReference: jest.fn().mockResolvedValue([]),
};

const adminUser = {
  id: 'user-1',
  email: 'admin@test.local',
  role: 'ADMIN',
  clinicId: 'clinic-1',
  permissions: [],
};

describe('LabOrdersService', () => {
  let service: LabOrdersService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSequences.nextNumber.mockResolvedValue('LAB-2026-000001');
    mockServiceOrders.createFromLabOrder.mockResolvedValue({ success: true });
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) =>
        callback(mockPrisma),
    );
    mockPrisma.labResult.count.mockResolvedValue(1);
    mockPrisma.labOrder.update.mockResolvedValue({});
    mockPrisma.labOrderItem.update.mockResolvedValue({});
    mockPrisma.labResult.upsert.mockResolvedValue({});
    mockPrisma.labResult.deleteMany.mockResolvedValue({ count: 0 });

    service = new LabOrdersService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
      mockSequences as unknown as DocumentSequenceService,
      mockServiceOrders as unknown as ServiceOrdersService,
      mockNotifications as unknown as NotificationsService,
      mockInventory as unknown as InventoryService,
    );
  });

  it('bloquea exámenes que requieren orden médica en solicitud directa', async () => {
    mockPrisma.patient.findFirst.mockResolvedValue({ id: 'patient-1' });
    mockPrisma.labExamType.findMany.mockResolvedValue([
      {
        id: 'exam-1',
        code: 'EXA-H7K2M9',
        name: 'Hemograma',
        requiresMedicalOrder: true,
        price: 80,
        serviceCatalogItem: { price: 80 },
      },
    ]);

    await expect(
      service.create(
        'clinic-1',
        'user-1',
        {
          source: LabOrderSource.DIRECT,
          patientId: 'patient-1',
          items: [{ examTypeId: 'exam-1' }],
        },
        adminUser,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.labOrder.create).not.toHaveBeenCalled();
  });

  it('crea orden directa, congela precio y genera orden de servicio', async () => {
    mockPrisma.patient.findFirst.mockResolvedValue({ id: 'patient-1' });
    mockPrisma.labExamType.findMany.mockResolvedValue([
      {
        id: 'exam-1',
        code: 'EXA-G4T8R2',
        name: 'Glucosa',
        sampleType: 'SUERO',
        requiresMedicalOrder: false,
        price: 35,
        serviceCatalogItem: { price: 40 },
      },
    ]);
    const created = {
      id: 'lab-1',
      clinicId: 'clinic-1',
      orderNumber: 'LAB-2026-000001',
      source: LabOrderSource.DIRECT,
      priority: 'ROUTINE',
      patientId: 'patient-1',
      status: LabOrderStatus.REQUESTED,
      items: [
        {
          id: 'item-1',
          examTypeId: 'exam-1',
          examCode: 'EXA-G4T8R2',
          examName: 'Glucosa',
          unitPrice: 40,
          status: 'PENDING',
          results: [],
          examType: {
            analytes: [
              {
                id: 'analyte-1',
                code: 'GLU',
                name: 'Glucosa',
                valueType: LabValueType.NUMBER,
                unit: 'mg/dL',
                referenceMin: 70,
                referenceMax: 110,
                criticalMin: 50,
                criticalMax: 250,
              },
            ],
          },
        },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockPrisma.labOrder.create.mockResolvedValue(created);
    mockPrisma.labOrder.findFirst.mockResolvedValue(created);

    const result = await service.create(
      'clinic-1',
      'user-1',
      {
        source: LabOrderSource.DIRECT,
        patientId: 'patient-1',
        items: [{ examTypeId: 'exam-1' }],
      },
      adminUser,
    );

    const createCall = mockPrisma.labOrder.create.mock.calls[0][0];
    expect(createCall.data.orderNumber).toBe('LAB-2026-000001');
    expect(createCall.data.items.create[0].unitPrice).toBe(40);
    expect(mockServiceOrders.createFromLabOrder).toHaveBeenCalledWith(
      'clinic-1',
      'user-1',
      'lab-1',
    );
    expect(result.data.orderNumber).toBe('LAB-2026-000001');
  });

  it('impide tomar muestra sin adelanto', async () => {
    const order = {
      id: 'lab-1',
      clinicId: 'clinic-1',
      status: LabOrderStatus.REQUESTED,
      serviceOrder: {
        id: 'so-1',
        status: 'PENDING_PAYMENT',
        patientPayable: 100,
        paidAmount: 0,
      },
      items: [],
    };
    mockPrisma.labOrder.findFirst.mockResolvedValue(order);

    await expect(
      service.collect(
        'clinic-1',
        'user-1',
        'lab-1',
        {},
        { ...adminUser, role: 'LAB' },
      ),
    ).rejects.toThrow(ConflictException);
    expect(mockPrisma.labOrder.update).not.toHaveBeenCalled();
  });

  it('permite tomar muestra con adelanto', async () => {
    const order = {
      id: 'lab-1',
      clinicId: 'clinic-1',
      status: LabOrderStatus.REQUESTED,
      serviceOrder: {
        id: 'so-1',
        status: 'PARTIALLY_PAID',
        patientPayable: 100,
        paidAmount: 50,
      },
      items: [],
    };
    mockPrisma.labOrder.findFirst
      .mockResolvedValueOnce(order)
      .mockResolvedValueOnce({ ...order, status: LabOrderStatus.IN_PROGRESS });

    const result = await service.collect(
      'clinic-1',
      'user-1',
      'lab-1',
      { notes: 'Ayunas' },
      { ...adminUser, role: 'LAB' },
    );

    expect(mockPrisma.labOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'lab-1' },
        data: expect.objectContaining({ status: LabOrderStatus.IN_PROGRESS }),
      }),
    );
    expect(result.data.status).toBe(LabOrderStatus.IN_PROGRESS);
  });

  it('calcula flag alto al registrar resultados numéricos', async () => {
    const order = {
      id: 'lab-1',
      clinicId: 'clinic-1',
      status: LabOrderStatus.IN_PROGRESS,
      items: [
        {
          id: 'item-1',
          examName: 'Glucosa',
          status: 'PENDING',
          results: [],
          examType: {
            analytes: [
              {
                id: 'analyte-1',
                code: 'GLU',
                name: 'Glucosa',
                valueType: LabValueType.NUMBER,
                unit: 'mg/dL',
                options: null,
                referenceMin: 70,
                referenceMax: 110,
                referenceText: null,
                criticalMin: 50,
                criticalMax: 250,
              },
            ],
          },
        },
      ],
    };
    mockPrisma.labOrder.findFirst.mockResolvedValue(order);

    await service.recordResults(
      'clinic-1',
      'user-1',
      'lab-1',
      {
        items: [
          {
            labOrderItemId: 'item-1',
            results: [{ analyteId: 'analyte-1', valueNumeric: 150 }],
          },
        ],
      },
      { ...adminUser, role: 'LAB' },
    );

    expect(mockPrisma.labResult.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          valueNumeric: 150,
          flag: 'HIGH',
          referenceText: '70 - 110 mg/dL',
        }),
      }),
    );
    expect(mockPrisma.labOrderItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'ENTERED' }),
      }),
    );
  });
});
