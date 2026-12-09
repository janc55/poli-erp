import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PdfService, formatPdfMoney } from './pdf.service';
import { PrismaService } from '../prisma/prisma.service';

const mockPrisma = {
  paymentReceipt: { findFirst: jest.fn() },
  serviceOrder: { findFirst: jest.fn() },
  cashVoucher: { findFirst: jest.fn() },
  cashSession: { findFirst: jest.fn() },
  prescription: { findFirst: jest.fn() },
  labOrder: { findFirst: jest.fn() },
  medicalRecord: { findFirst: jest.fn() },
};

const mockConfig = {
  get: jest.fn((key: string, fallback?: unknown) =>
    key === 'WEB_URL' ? 'https://erp.test' : fallback,
  ),
};

const clinic = {
  name: 'Policonsultorio UNIOR',
  legalName: 'UNIOR SRL',
  nit: '123456789',
  address: 'Av. Principal 100',
  city: 'La Paz',
  phone: '+591 70000000',
  email: 'info@unior.local',
  currency: 'BOB',
  currencySymbol: 'Bs.',
  locale: 'es-BO',
  timezone: 'America/La_Paz',
  nonFiscalFooter: 'DOCUMENTO DE CONTROL INTERNO',
  logoUrl: null,
};

const patient = {
  id: 'patient-1',
  firstName: 'Ana',
  lastName: 'Pérez',
  dni: '1234567',
  birthDate: new Date('1990-01-01T00:00:00Z'),
  phone: '70000000',
};

const receipt = {
  id: 'receipt-1',
  receiptNumber: 'REC-2026-000001',
  concept: 'Cobro de servicios',
  method: 'CASH',
  reference: null,
  amount: 150,
  receivedAmount: 200,
  changeAmount: 50,
  paymentDetails: null,
  status: 'ISSUED',
  issuedAt: new Date('2026-12-04T10:00:00Z'),
  issuedBy: { firstName: 'Caja', lastName: 'Uno', profile: null },
  voidedBy: null,
  clinic,
  patient,
  cashSession: null,
  serviceOrder: {
    subtotal: 150,
    discount: 0,
    insuranceCovered: 0,
    balance: 0,
    items: [
      {
        description: 'Consulta médica',
        quantity: 1,
        unitPrice: 150,
        total: 150,
      },
    ],
  },
};

describe('PdfService', () => {
  let service: PdfService;

  beforeEach(() => {
    service = new PdfService(
      mockPrisma as unknown as PrismaService,
      mockConfig as unknown as ConfigService,
    );
    jest.clearAllMocks();
  });

  it('formatea importes con símbolo y separador boliviano', () => {
    expect(formatPdfMoney(1500)).toBe('Bs. 1.500,00');
    expect(formatPdfMoney('99.5')).toBe('Bs. 99,50');
    expect(formatPdfMoney(-3)).toBe('-Bs. 3,00');
  });

  it('genera un recibo A4 válido', async () => {
    mockPrisma.paymentReceipt.findFirst.mockResolvedValueOnce(receipt);

    const buffer = await service.receiptPdf('clinic-1', 'receipt-1', 'a4');

    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(1000);
    expect(mockPrisma.paymentReceipt.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'receipt-1', clinicId: 'clinic-1' },
      }),
    );
  });

  it('genera un recibo en formato ticket 80mm', async () => {
    mockPrisma.paymentReceipt.findFirst.mockResolvedValueOnce(receipt);

    const buffer = await service.receiptPdf(
      'clinic-1',
      'receipt-1',
      'ticket80',
    );

    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('devuelve 404 si el recibo no pertenece a la clínica', async () => {
    mockPrisma.paymentReceipt.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.receiptPdf('clinic-2', 'receipt-1'),
    ).rejects.toThrow(NotFoundException);
  });
});
