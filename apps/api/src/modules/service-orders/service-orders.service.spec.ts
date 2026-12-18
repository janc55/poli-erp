import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma, ServiceOrderStatus } from '@poli-erp/database';
import { ServiceOrdersService } from './service-orders.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DocumentSequenceService } from '../../shared/sequences/document-sequence.service';

const mockPrisma = {
  patient: { findFirst: jest.fn() },
  serviceCatalogItem: { findFirst: jest.fn() },
  product: { findFirst: jest.fn() },
  labExamType: { findFirst: jest.fn() },
  patientInsurance: { findFirst: jest.fn() },
  serviceOrder: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  appointment: { findFirst: jest.fn() },
  medicalRecord: { findFirst: jest.fn() },
  labOrder: { findFirst: jest.fn() },
  prescription: { findFirst: jest.fn() },
  $transaction: jest.fn(),
};

const mockAudit = { log: jest.fn().mockResolvedValue(undefined) };
const mockSequences = {
  nextNumber: jest.fn().mockResolvedValue('OS-2026-000001'),
};

describe('ServiceOrdersService', () => {
  let service: ServiceOrdersService;

  beforeEach(() => {
    service = new ServiceOrdersService(
      mockPrisma as unknown as PrismaService,
      mockAudit as unknown as AuditService,
      mockSequences as unknown as DocumentSequenceService,
    );
    jest.clearAllMocks();

    mockPrisma.patient.findFirst.mockResolvedValue({ id: 'patient-1' });
    mockPrisma.serviceCatalogItem.findFirst.mockResolvedValue({
      id: 'catalog-1',
      name: 'Consulta médica',
      price: new Prisma.Decimal(100),
    });
    mockPrisma.patientInsurance.findFirst.mockResolvedValue(null);
    mockPrisma.serviceOrder.findFirst.mockResolvedValue(null);
    mockPrisma.serviceOrder.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'order-1',
        ...data,
        items: [],
      }),
    );
    mockPrisma.serviceOrder.update.mockResolvedValue({
      id: 'order-1',
      status: ServiceOrderStatus.CANCELLED,
    });
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma),
    );
  });

  it('crea una orden con totales y secuencia OS', async () => {
    const result = await service.create('clinic-1', 'user-1', {
      patientId: 'patient-1',
      items: [
        {
          serviceCatalogItemId: 'catalog-1',
          quantity: 2,
          discount: 10,
        },
      ],
      discount: 5,
    });

    expect(mockSequences.nextNumber).toHaveBeenCalledWith(
      mockPrisma,
      'clinic-1',
      'SERVICE_ORDER',
      'OS',
    );
    const createCall = mockPrisma.serviceOrder.create.mock.calls[0][0];
    expect(createCall.data.orderNumber).toBe('OS-2026-000001');
    expect(createCall.data.subtotal.toString()).toBe('190');
    expect(createCall.data.discount.toString()).toBe('5');
    expect(createCall.data.patientPayable.toString()).toBe('185');
    expect(createCall.data.status).toBe('PENDING_PAYMENT');
    expect(mockAudit.log).toHaveBeenCalled();
    expect(result.success).toBe(true);
  });

  it('aplica cobertura de seguro vigente', async () => {
    mockPrisma.patientInsurance.findFirst.mockResolvedValue({
      insuranceProvider: {
        agreements: [{ coveragePercent: new Prisma.Decimal(50) }],
      },
    });

    await service.create('clinic-1', 'user-1', {
      patientId: 'patient-1',
      items: [{ serviceCatalogItemId: 'catalog-1', quantity: 1 }],
    });

    const createCall = mockPrisma.serviceOrder.create.mock.calls[0][0];
    expect(createCall.data.insuranceCovered.toString()).toBe('50');
    expect(createCall.data.patientPayable.toString()).toBe('50');
  });

  it('genera una orden desde laboratorio con precios de exámenes', async () => {
    mockPrisma.labOrder.findFirst.mockResolvedValue({
      id: 'lab-1',
      patientId: 'patient-1',
      notes: null,
      medicalRecord: { id: 'medical-record-1' },
      items: [
        {
          examTypeId: 'exam-1',
          examName: 'Hemograma completo',
          unitPrice: new Prisma.Decimal(120),
          examType: {
            id: 'exam-1',
            name: 'Hemograma completo',
            price: new Prisma.Decimal(120),
            serviceCatalogItemId: 'catalog-lab-1',
          },
        },
        {
          examTypeId: 'exam-2',
          examName: 'Glucosa',
          unitPrice: new Prisma.Decimal(80),
          examType: {
            id: 'exam-2',
            name: 'Glucosa',
            price: new Prisma.Decimal(80),
            serviceCatalogItemId: 'catalog-lab-2',
          },
        },
      ],
    });

    const result = await service.createFromLabOrder(
      'clinic-1',
      'user-1',
      'lab-1',
    );

    const createCall = mockPrisma.serviceOrder.create.mock.calls[0][0];
    expect(createCall.data.source).toBe('LAB_ORDER');
    expect(createCall.data.labOrderId).toBe('lab-1');
    expect(createCall.data.medicalRecordId).toBe('medical-record-1');
    expect(createCall.data.subtotal.toString()).toBe('200');
    expect(createCall.data.items.create).toHaveLength(2);
    expect(result.success).toBe(true);
  });

  it('genera una orden desde receta con productos y cantidades', async () => {
    mockPrisma.prescription.findFirst.mockResolvedValue({
      id: 'rx-1',
      patientId: 'patient-1',
      notes: 'Tomar con alimentos',
      medicalRecord: { id: 'medical-record-1' },
      items: [
        {
          productId: 'product-1',
          medicationName: 'Amoxicilina 500mg',
          quantity: 2,
          product: {
            id: 'product-1',
            salePrice: new Prisma.Decimal(250),
          },
        },
      ],
    });

    await service.createFromPrescription('clinic-1', 'user-1', 'rx-1');

    const createCall = mockPrisma.serviceOrder.create.mock.calls[0][0];
    expect(createCall.data.source).toBe('PRESCRIPTION');
    expect(createCall.data.prescriptionId).toBe('rx-1');
    expect(createCall.data.subtotal.toString()).toBe('500');
    expect(createCall.data.items.create[0].quantity).toBe(2);
    expect(createCall.data.items.create[0].productId).toBe('product-1');
  });

  it('devuelve la orden existente al generar desde una cita', async () => {
    mockPrisma.appointment.findFirst.mockResolvedValue({
      id: 'appointment-1',
      patientId: 'patient-1',
      patient: { id: 'patient-1' },
      specialty: { id: 'specialty-1' },
      medicalRecord: null,
      reason: 'Control',
    });
    mockPrisma.serviceOrder.findFirst.mockResolvedValue({
      id: 'existing-order',
      orderNumber: 'OS-2026-000001',
    });

    const result = await service.createFromAppointment(
      'clinic-1',
      'user-1',
      'appointment-1',
    );

    expect(result.data.id).toBe('existing-order');
    expect(mockPrisma.serviceOrder.create).not.toHaveBeenCalled();
  });

  it('rechaza cancelar una orden pagada', async () => {
    mockPrisma.serviceOrder.findFirst.mockResolvedValue({
      id: 'order-1',
      status: ServiceOrderStatus.PAID,
      paidAmount: new Prisma.Decimal(100),
      receipts: [],
    });

    await expect(
      service.cancel('clinic-1', 'user-1', 'order-1', { reason: 'Error' }),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.serviceOrder.update).not.toHaveBeenCalled();
  });

  it('cancela una orden pendiente sin recibos', async () => {
    mockPrisma.serviceOrder.findFirst.mockResolvedValue({
      id: 'order-1',
      status: ServiceOrderStatus.PENDING_PAYMENT,
      paidAmount: new Prisma.Decimal(0),
      receipts: [],
    });

    const result = await service.cancel('clinic-1', 'user-1', 'order-1', {
      reason: 'Paciente no asistió',
    });

    expect(result.success).toBe(true);
    expect(mockPrisma.serviceOrder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'order-1' },
        data: expect.objectContaining({
          status: ServiceOrderStatus.CANCELLED,
          cancellationReason: 'Paciente no asistió',
        }),
      }),
    );
    expect(mockAudit.log).toHaveBeenCalled();
  });

  it('rechaza vincular una cita de otro paciente', async () => {
    mockPrisma.appointment.findFirst.mockResolvedValue({
      patientId: 'patient-2',
    });

    await expect(
      service.create('clinic-1', 'user-1', {
        patientId: 'patient-1',
        appointmentId: 'appointment-1',
        items: [{ serviceCatalogItemId: 'catalog-1', quantity: 1 }],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.serviceOrder.create).not.toHaveBeenCalled();
  });

  it('rechaza crear una orden duplicada por cita', async () => {
    mockPrisma.serviceOrder.findFirst.mockResolvedValue({
      id: 'existing-order',
    });

    await expect(
      service.create('clinic-1', 'user-1', {
        patientId: 'patient-1',
        appointmentId: 'appointment-1',
        items: [{ serviceCatalogItemId: 'catalog-1', quantity: 1 }],
      }),
    ).rejects.toThrow(ConflictException);
  });
});
