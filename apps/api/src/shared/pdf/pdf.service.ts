import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { PrismaService } from '../prisma/prisma.service';
import { amountInWords } from './amount-in-words';

export type PdfFormat = 'halfLetter' | 'a4' | 'ticket80';

export interface AccountingReportColumn {
  header: string;
  width: number;
  align?: 'left' | 'right' | 'center';
}

export interface AccountingReportRow {
  cells: string[];
  bold?: boolean;
}

export interface AccountingReportSection {
  title: string;
  columns: AccountingReportColumn[];
  rows: AccountingReportRow[];
  totals?: string[];
}

export interface AccountingReportOptions {
  title: string;
  subtitle?: string;
  meta?: Array<{ label: string; value: string }>;
  sections: AccountingReportSection[];
  notes?: string[];
}

type Doc = PDFKit.PDFDocument;

interface ClinicInfo {
  name: string;
  legalName?: string | null;
  nit?: string | null;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  currencySymbol: string;
  timezone: string;
  nonFiscalFooter: string;
  logoUrl?: string | null;
}

interface PdfOptions {
  clinic: ClinicInfo;
  format: PdfFormat;
  title: string;
  subtitle?: string;
}

const COLORS = {
  primary: '#2F3033',
  muted: '#58595B',
  line: '#D9D9DC',
  accent: '#C82022',
  accentDark: '#911A1C',
  danger: '#8F1D1F',
};

const METHOD_LABELS: Record<string, string> = {
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  TRANSFER: 'Transferencia',
  QR: 'QR Simple',
  INSURANCE: 'Seguro',
  MIXED: 'Mixto',
};

const VOUCHER_LABELS: Record<string, string> = {
  INCOME: 'Ingreso',
  EXPENSE: 'Egreso',
  REFUND: 'Devolución',
};

const JOURNAL_CATEGORY_LABELS: Record<string, string> = {
  INCOME: 'COMPROBANTE DE INGRESO',
  EXPENSE: 'COMPROBANTE DE EGRESO',
  TRANSFER: 'COMPROBANTE DE TRASPASO',
};

const JOURNAL_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Borrador',
  POSTED: 'Contabilizado',
  REVERSED: 'Revertido',
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Borrador',
  PENDING_PAYMENT: 'Pendiente de pago',
  PARTIALLY_PAID: 'Pago parcial',
  PAID: 'Pagado',
  CANCELLED: 'Cancelada',
  ISSUED: 'Emitido',
  VOIDED: 'Anulado',
  OPEN: 'Abierta',
  CLOSED: 'Cerrada',
  ACTIVE: 'Activa',
  DISPENSED: 'Dispensada',
  EXPIRED: 'Expirada',
  REQUESTED: 'Solicitada',
  IN_PROGRESS: 'En proceso',
  COMPLETED: 'Completada',
  PENDING: 'Pendiente',
  ENTERED: 'Ingresado',
  VALIDATED: 'Validado',
};

const SOURCE_LABELS: Record<string, string> = {
  APPOINTMENT: 'Cita',
  CONSULTATION: 'Consulta',
  LAB_ORDER: 'Orden de laboratorio',
  PRESCRIPTION: 'Receta',
  DIRECT_SALE: 'Venta directa',
};

const VITAL_LABELS: Record<string, string> = {
  bloodPressure: 'Presión arterial',
  bloodPressureSystolic: 'Presión sistólica',
  bloodPressureDiastolic: 'Presión diastólica',
  heartRate: 'Frecuencia cardíaca',
  temperature: 'Temperatura',
  respiratoryRate: 'Frecuencia respiratoria',
  oxygenSaturation: 'Saturación de oxígeno',
  weight: 'Peso',
  height: 'Talla',
  bmi: 'IMC',
};

const methodLabel = (method: string) =>
  METHOD_LABELS[method] ?? method;

const statusLabel = (status: string) =>
  STATUS_LABELS[status] ?? status;

export function formatPdfMoney(value: unknown, symbol = 'Bs.'): string {
  const number = Number(value ?? 0);
  const safe = Number.isFinite(number) ? number : 0;
  const [integer, decimals] = Math.abs(safe).toFixed(2).split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${safe < 0 ? '-' : ''}${symbol} ${grouped},${decimals}`;
}

@Injectable()
export class PdfService {
  private brandLogoCache: Buffer | null | undefined;

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  // ────────────────────────────── Contabilidad ───────────────────────────

  async accountingReportPdf(
    clinicId: string,
    report: AccountingReportOptions,
  ): Promise<Buffer> {
    const clinic = await this.prisma.clinic.findUnique({
      where: { id: clinicId },
    });
    if (!clinic) throw new NotFoundException('Clínica no encontrada');

    return this.render(
      {
        clinic,
        format: 'halfLetter',
        title: report.title,
        subtitle: report.subtitle,
      },
      async (doc) => {
        for (const item of report.meta ?? []) {
          this.kv(doc, item.label, item.value, true);
        }

        for (const section of report.sections) {
          this.sectionTitle(doc, section.title);
          if (section.rows.length === 0) {
            doc
              .font('Helvetica')
              .fontSize(9)
              .fillColor(COLORS.muted)
              .text('Sin movimientos en el período.');
          } else {
            this.tableHeader(
              doc,
              section.columns.map((column) => ({
                label: column.header,
                width: column.width,
                align: column.align,
              })),
            );
            for (const row of section.rows) {
              this.tableRow(
                doc,
                section.columns.map((column, index) => ({
                  text: row.cells[index] ?? '',
                  width: column.width,
                  align: column.align,
                })),
                row.bold,
              );
            }
            if (section.totals) {
              this.tableRow(
                doc,
                section.columns.map((column, index) => ({
                  text: section.totals?.[index] ?? '',
                  width: column.width,
                  align: column.align,
                })),
                true,
              );
            }
          }
        }

        if (report.notes?.length) {
          this.sectionTitle(doc, 'Notas');
          for (const note of report.notes) {
            this.kv(doc, 'Nota', note);
          }
        }
      },
    );
  }

  async journalEntryPdf(clinicId: string, entryId: string): Promise<Buffer> {
    const entry = await this.prisma.journalEntry.findFirst({
      where: { id: entryId, clinicId },
      include: {
        clinic: true,
        fiscalPeriod: true,
        createdBy: { select: { firstName: true, lastName: true } },
        postedBy: { select: { firstName: true, lastName: true } },
        lines: {
          include: {
            account: { select: { code: true, name: true } },
            costCenter: { select: { code: true, name: true } },
          },
          orderBy: { lineNumber: 'asc' },
        },
      },
    });
    if (!entry) throw new NotFoundException('Asiento contable no encontrado');

    const clinic = entry.clinic;
    return this.render(
      {
        clinic,
        format: 'halfLetter',
        title:
          JOURNAL_CATEGORY_LABELS[entry.category] ??
          'COMPROBANTE CONTABLE',
        subtitle: entry.entryNumber,
      },
      async (doc) => {
        this.kv(doc, 'Fecha', this.shortDate(entry.entryDate));
        this.kv(doc, 'Período', entry.fiscalPeriod.name);
        this.kv(
          doc,
          'Estado',
          JOURNAL_STATUS_LABELS[entry.status] ?? entry.status,
        );
        this.kv(doc, 'Descripción', entry.description);
        if (entry.reference) this.kv(doc, 'Referencia', entry.reference);
        this.kv(
          doc,
          'Elaborado por',
          `${entry.createdBy.firstName} ${entry.createdBy.lastName}`,
        );
        if (entry.postedBy) {
          this.kv(
            doc,
            'Contabilizado por',
            `${entry.postedBy.firstName} ${entry.postedBy.lastName}`,
          );
        }

        this.sectionTitle(doc, 'Detalle del asiento');
        this.tableHeader(doc, [
          { label: 'Cuenta', width: 0.36 },
          { label: 'Descripción', width: 0.36 },
          { label: 'Debe', width: 0.14, align: 'right' },
          { label: 'Haber', width: 0.14, align: 'right' },
        ]);
        for (const line of entry.lines) {
          this.tableRow(doc, [
            {
              text: `${line.account.code} ${line.account.name}`,
              width: 0.36,
            },
            {
              text:
                line.description ??
                (line.costCenter
                  ? `${line.costCenter.code} ${line.costCenter.name}`
                  : ''),
              width: 0.36,
            },
            {
              text: formatPdfMoney(line.debit, clinic.currencySymbol),
              width: 0.14,
              align: 'right',
            },
            {
              text: formatPdfMoney(line.credit, clinic.currencySymbol),
              width: 0.14,
              align: 'right',
            },
          ]);
        }
        this.tableRow(
          doc,
          [
            { text: 'TOTALES', width: 0.72 },
            {
              text: formatPdfMoney(entry.totalDebit, clinic.currencySymbol),
              width: 0.14,
              align: 'right',
            },
            {
              text: formatPdfMoney(entry.totalCredit, clinic.currencySymbol),
              width: 0.14,
              align: 'right',
            },
          ],
          true,
        );

        if (entry.status === 'DRAFT') this.watermark(doc, 'BORRADOR');
        if (entry.status === 'REVERSED') this.watermark(doc, 'REVERTIDO');

        this.spacer(doc, 20);
        this.signatureLines(doc, ['Elaborado por', 'Contabilidad']);
      },
    );
  }

  // ───────────────────────────── Comerciales ─────────────────────────────

  async receiptPdf(
    clinicId: string,
    receiptId: string,
    format: PdfFormat = 'halfLetter',
  ): Promise<Buffer> {
    const receipt = await this.prisma.paymentReceipt.findFirst({
      where: { id: receiptId, clinicId },
      include: {
        clinic: true,
        patient: true,
        issuedBy: { include: { profile: true } },
        voidedBy: true,
        cashSession: { include: { cashRegister: true } },
        serviceOrder: { include: { items: true } },
      },
    });
    if (!receipt) throw new NotFoundException('Recibo no encontrado');

    const clinic = receipt.clinic;
    const qr = await this.qr(
      `${this.webUrl()}/receipts/${receipt.id}`,
    );

    return this.render(
      {
        clinic,
        format,
        title: 'RECIBO DE PAGO',
        subtitle: receipt.receiptNumber,
      },
      async (doc) => {
        this.patientBlock(doc, receipt.patient);

        this.kv(doc, 'Concepto', receipt.concept);
        this.kv(doc, 'Método de pago', methodLabel(receipt.method));
        if (receipt.reference) this.kv(doc, 'Referencia', receipt.reference);
        if (receipt.cashSession) {
          this.kv(
            doc,
            'Caja',
            `${receipt.cashSession.cashRegister.name} (${statusLabel(
              receipt.cashSession.status,
            )})`,
          );
        }

        if (receipt.serviceOrder) {
          this.sectionTitle(doc, 'Detalle de la orden');
          this.tableHeader(doc, [
            { label: 'Descripción', width: 0.56 },
            { label: 'Cant.', width: 0.12, align: 'right' },
            { label: 'P. unit.', width: 0.16, align: 'right' },
            { label: 'Total', width: 0.16, align: 'right' },
          ]);
          for (const item of receipt.serviceOrder.items) {
            this.tableRow(doc, [
              { text: item.description, width: 0.56 },
              { text: String(item.quantity), width: 0.12, align: 'right' },
              {
                text: formatPdfMoney(item.unitPrice, clinic.currencySymbol),
                width: 0.16,
                align: 'right',
              },
              {
                text: formatPdfMoney(item.total, clinic.currencySymbol),
                width: 0.16,
                align: 'right',
              },
            ]);
          }
          this.spacer(doc, 6);
          this.totalRow(
            doc,
            'Subtotal',
            formatPdfMoney(receipt.serviceOrder.subtotal, clinic.currencySymbol),
          );
          this.totalRow(
            doc,
            'Descuento',
            formatPdfMoney(receipt.serviceOrder.discount, clinic.currencySymbol),
          );
          this.totalRow(
            doc,
            'Cobertura de seguro',
            formatPdfMoney(
              receipt.serviceOrder.insuranceCovered,
              clinic.currencySymbol,
            ),
          );
          this.totalRow(
            doc,
            'Saldo de la orden',
            formatPdfMoney(receipt.serviceOrder.balance, clinic.currencySymbol),
          );
        }

        this.spacer(doc, 8);
        this.highlightBox(
          doc,
          'MONTO DEL RECIBO',
          formatPdfMoney(receipt.amount, clinic.currencySymbol),
        );
        this.kv(doc, 'Literal', amountInWords(Number(receipt.amount)));

        if (receipt.receivedAmount !== null && receipt.receivedAmount !== undefined) {
          this.kv(
            doc,
            'Efectivo recibido',
            formatPdfMoney(receipt.receivedAmount, clinic.currencySymbol),
          );
        }
        if (receipt.changeAmount !== null && receipt.changeAmount !== undefined) {
          this.kv(
            doc,
            'Cambio',
            formatPdfMoney(receipt.changeAmount, clinic.currencySymbol),
          );
        }

        if (
          receipt.method === 'MIXED' &&
          Array.isArray(receipt.paymentDetails)
        ) {
          this.sectionTitle(doc, 'Desglose del pago mixto');
          for (const detail of receipt.paymentDetails as Array<
            Record<string, unknown>
          >) {
            this.kv(
              doc,
              methodLabel(String(detail.method)),
              formatPdfMoney(detail.amount, clinic.currencySymbol),
              true,
            );
          }
        }

        this.kv(
          doc,
          'Emitido por',
          `${receipt.issuedBy.firstName} ${receipt.issuedBy.lastName}`,
        );
        this.kv(doc, 'Fecha de emisión', this.date(receipt.issuedAt, clinic));

        if (receipt.status === 'VOIDED') {
          this.watermark(doc, 'ANULADO');
          if (receipt.voidReason) {
            this.spacer(doc, 6);
            this.kv(doc, 'Motivo de anulación', receipt.voidReason);
          }
        }

        await this.drawQr(doc, qr, 'Verificación');
      },
    );
  }

  async serviceOrderPdf(clinicId: string, orderId: string): Promise<Buffer> {
    const order = await this.prisma.serviceOrder.findFirst({
      where: { id: orderId, clinicId },
      include: {
        clinic: true,
        patient: true,
        createdBy: true,
        items: {
          include: {
            serviceCatalogItem: true,
            product: true,
            labExamType: true,
          },
        },
      },
    });
    if (!order) throw new NotFoundException('Orden de servicio no encontrada');

    const clinic = order.clinic;
    const qr = await this.qr(`${this.webUrl()}/service-orders/${order.id}`);

    return this.render(
      {
        clinic,
        format: 'halfLetter',
        title: 'ORDEN DE SERVICIO',
        subtitle: order.orderNumber,
      },
      async (doc) => {
        this.infoCard(
          doc,
          [
            {
              label: 'Paciente',
              value: `${order.patient.firstName} ${order.patient.lastName}`,
              span: 2,
            },
            { label: 'CI', value: order.patient.dni ?? '—' },
            { label: 'Teléfono', value: order.patient.phone ?? '—' },
            {
              label: 'Nacimiento',
              value: order.patient.birthDate
                ? this.shortDate(order.patient.birthDate)
                : '—',
            },
            {
              label: 'Origen',
              value: SOURCE_LABELS[order.source] ?? order.source,
            },
            { label: 'Estado', value: statusLabel(order.status) },
            {
              label: 'Fecha',
              value: this.shortDate(order.createdAt),
            },
          ],
          4,
        );
        if (order.notes) this.kv(doc, 'Notas', order.notes);

        this.sectionTitle(doc, 'Detalle');
        this.tableHeader(doc, [
          { label: 'Descripción', width: 0.5 },
          { label: 'Cant.', width: 0.1, align: 'right' },
          { label: 'P. unit.', width: 0.14, align: 'right' },
          { label: 'Desc.', width: 0.12, align: 'right' },
          { label: 'Total', width: 0.14, align: 'right' },
        ]);
        for (const item of order.items) {
          this.tableRow(doc, [
            { text: item.description, width: 0.5 },
            { text: String(item.quantity), width: 0.1, align: 'right' },
            {
              text: formatPdfMoney(item.unitPrice, clinic.currencySymbol),
              width: 0.14,
              align: 'right',
            },
            {
              text: formatPdfMoney(item.discount, clinic.currencySymbol),
              width: 0.12,
              align: 'right',
            },
            {
              text: formatPdfMoney(item.total, clinic.currencySymbol),
              width: 0.14,
              align: 'right',
            },
          ]);
        }

        this.spacer(doc, doc.page.height < 500 ? 2 : 8);
        this.totalRow(
          doc,
          'Subtotal',
          formatPdfMoney(order.subtotal, clinic.currencySymbol),
        );
        this.totalRow(
          doc,
          'Descuento',
          formatPdfMoney(order.discount, clinic.currencySymbol),
        );
        this.totalRow(
          doc,
          'Cobertura de seguro',
          formatPdfMoney(order.insuranceCovered, clinic.currencySymbol),
        );
        this.highlightBox(
          doc,
          'SALDO PENDIENTE',
          formatPdfMoney(order.balance, clinic.currencySymbol),
        );

        const margin = doc.page.margins.left;
        const pageWidth = doc.page.width - margin * 2;
        const qrSize = doc.page.height < 500 ? 48 : 66;
        const footerGap = doc.page.height < 500 ? 12 : 18;
        const leftWidth = pageWidth - qrSize - footerGap;

        this.ensureSpace(doc, qrSize + (doc.page.height < 500 ? 8 : 16));
        const footerTop = doc.y + 1;
        let leftY = footerTop;
        leftY += this.kvColumn(
          doc,
          'Pagado',
          formatPdfMoney(order.paidAmount, clinic.currencySymbol),
          margin,
          leftY,
          leftWidth,
        );
        leftY += this.kvColumn(
          doc,
          'Literal del saldo',
          amountInWords(Number(order.balance)),
          margin,
          leftY,
          leftWidth,
        );
        leftY += this.kvColumn(
          doc,
          'Creado por',
          `${order.createdBy.firstName} ${order.createdBy.lastName}`,
          margin,
          leftY,
          leftWidth,
        );

        const qrX = margin + pageWidth - qrSize;
        doc.image(qr, qrX, footerTop, { width: qrSize });
        doc
          .font('Helvetica')
          .fontSize(7)
          .fillColor(COLORS.muted)
          .text('Escanear para verificar', qrX, footerTop + qrSize + 4, {
            width: qrSize,
            align: 'center',
          });
        doc.y = Math.max(
          leftY,
          footerTop + qrSize + (doc.page.height < 500 ? 12 : 18),
        );

        if (order.status === 'CANCELLED') {
          this.watermark(doc, 'CANCELADA');
        }
      },
    );
  }

  async cashVoucherPdf(clinicId: string, voucherId: string): Promise<Buffer> {
    const voucher = await this.prisma.cashVoucher.findFirst({
      where: { id: voucherId, clinicId },
      include: {
        clinic: true,
        cashSession: { include: { cashRegister: true } },
        createdBy: true,
      },
    });
    if (!voucher) throw new NotFoundException('Vale no encontrado');
    const clinic = voucher.clinic;
    const qr = await this.qr(`${this.webUrl()}/cash-sessions/vouchers/${voucher.id}`);

    return this.render(
      {
        clinic,
        format: 'halfLetter',
        title: 'COMPROBANTE DE CAJA',
        subtitle: voucher.voucherNumber,
      },
      async (doc) => {
        this.kv(
          doc,
          'Tipo',
          VOUCHER_LABELS[voucher.type] ?? voucher.type,
          true,
        );
        this.kv(
          doc,
          'Caja',
          voucher.cashSession.cashRegister.name,
        );
        this.kv(doc, 'Beneficiario', voucher.beneficiary);
        this.kv(doc, 'Concepto', voucher.concept);
        if (voucher.reference) this.kv(doc, 'Referencia', voucher.reference);
        this.kv(doc, 'Fecha', this.date(voucher.issuedAt, clinic));

        this.spacer(doc, 8);
        this.highlightBox(
          doc,
          'MONTO',
          formatPdfMoney(voucher.amount, clinic.currencySymbol),
        );
        this.kv(doc, 'Literal', amountInWords(Number(voucher.amount)));
        this.kv(
          doc,
          'Registrado por',
          `${voucher.createdBy.firstName} ${voucher.createdBy.lastName}`,
        );

        if (voucher.status === 'VOIDED') {
          this.watermark(doc, 'ANULADO');
          if (voucher.voidReason) {
            this.kv(doc, 'Motivo de anulación', voucher.voidReason);
          }
        }

        this.spacer(doc, 20);
        this.signatureLines(doc, ['Entregado por', 'Recibido por']);
        await this.drawQr(doc, qr, 'Verificación');
      },
    );
  }

  async cashSessionReportPdf(
    clinicId: string,
    sessionId: string,
  ): Promise<Buffer> {
    const session = await this.prisma.cashSession.findFirst({
      where: { id: sessionId, cashRegister: { clinicId } },
      include: {
        cashRegister: { include: { clinic: true } },
        openedBy: { select: { firstName: true, lastName: true } },
        closedBy: { select: { firstName: true, lastName: true } },
        payments: true,
        paymentReceipts: {
          where: { status: 'ISSUED' },
          include: {
            patient: { select: { firstName: true, lastName: true } },
          },
          orderBy: { issuedAt: 'asc' },
        },
        cashVouchers: {
          where: { status: 'ISSUED' },
          orderBy: { issuedAt: 'asc' },
        },
      },
    });
    if (!session) throw new NotFoundException('Sesión de caja no encontrada');

    const clinic = session.cashRegister.clinic;
    const receipts = session.paymentReceipts;
    const vouchers = session.cashVouchers;

    const receiptsByMethod: Record<string, number> = {};
    let cashIn = 0;
    for (const receipt of receipts) {
      receiptsByMethod[receipt.method] =
        (receiptsByMethod[receipt.method] ?? 0) + Number(receipt.amount);
      if (receipt.method === 'CASH') cashIn += Number(receipt.amount);
      if (receipt.method === 'MIXED' && Array.isArray(receipt.paymentDetails)) {
        for (const detail of receipt.paymentDetails as Array<
          Record<string, unknown>
        >) {
          if (detail.method === 'CASH') {
            cashIn += Number(detail.amount) || 0;
          }
        }
      }
    }
    for (const payment of session.payments) {
      if (payment.method === 'CASH') cashIn += Number(payment.amount);
    }
    let voucherIn = 0;
    let voucherOut = 0;
    for (const voucher of vouchers) {
      if (voucher.type === 'INCOME') voucherIn += Number(voucher.amount);
      else voucherOut += Number(voucher.amount);
    }
    const calculated =
      Number(session.openingAmount) + cashIn + voucherIn - voucherOut;
    const expected = session.expectedAmount
      ? Number(session.expectedAmount)
      : calculated;

    return this.render(
      {
        clinic,
        format: 'a4',
        title: 'ARQUEO Y CIERRE DE CAJA',
        subtitle: `Sesión ${session.id.slice(0, 8)}`,
      },
      async (doc) => {
        this.infoCard(
          doc,
          [
            {
              label: 'Caja',
              value: session.cashRegister.name,
              span: 2,
            },
            { label: 'Estado', value: statusLabel(session.status) },
            {
              label: 'Apertura',
              value: this.compactDateTime(session.openedAt, clinic),
            },
            {
              label: 'Abierta por',
              value: `${session.openedBy.firstName} ${session.openedBy.lastName}`,
              span: 2,
            },
            {
              label: 'Cierre',
              value: session.closedAt
                ? this.compactDateTime(session.closedAt, clinic)
                : '—',
            },
            {
              label: 'Cerrada por',
              value: session.closedBy
                ? `${session.closedBy.firstName} ${session.closedBy.lastName}`
                : '—',
            },
          ],
          4,
        );

        this.sectionTitle(doc, 'Resumen');
        this.infoCard(
          doc,
          [
            {
              label: 'Monto de apertura',
              value: formatPdfMoney(
                session.openingAmount,
                clinic.currencySymbol,
              ),
            },
            {
              label: 'Recibos emitidos',
              value: formatPdfMoney(
                receipts.reduce((sum, r) => sum + Number(r.amount), 0),
                clinic.currencySymbol,
              ),
            },
            {
              label: 'Vales de ingreso',
              value: formatPdfMoney(voucherIn, clinic.currencySymbol),
            },
            {
              label: 'Vales de egreso/devolución',
              value: formatPdfMoney(voucherOut, clinic.currencySymbol),
            },
          ],
          2,
        );
        this.highlightBox(
          doc,
          'EFECTIVO ESPERADO',
          formatPdfMoney(expected, clinic.currencySymbol),
        );
        if (
          (session.closingAmount !== null &&
            session.closingAmount !== undefined) ||
          (session.difference !== null && session.difference !== undefined)
        ) {
          this.infoCard(
            doc,
            [
              {
                label: 'Monto declarado',
                value:
                  session.closingAmount !== null &&
                  session.closingAmount !== undefined
                    ? formatPdfMoney(
                        session.closingAmount,
                        clinic.currencySymbol,
                      )
                    : '—',
              },
              {
                label: 'Diferencia',
                value:
                  session.difference !== null &&
                  session.difference !== undefined
                    ? formatPdfMoney(
                        session.difference,
                        clinic.currencySymbol,
                      )
                    : '—',
              },
            ],
            2,
          );
        }

        const methods = Object.keys(receiptsByMethod);
        if (methods.length > 0) {
          this.sectionTitle(doc, 'Cobros por método');
          this.infoCard(
            doc,
            methods.map((method) => ({
              label: methodLabel(method),
              value: formatPdfMoney(
                receiptsByMethod[method],
                clinic.currencySymbol,
              ),
            })),
            2,
          );
        }

        if (receipts.length > 0) {
          this.sectionTitle(doc, 'Recibos emitidos');
          this.tableHeader(doc, [
            { label: 'Número', width: 0.22 },
            { label: 'Paciente', width: 0.44 },
            { label: 'Método', width: 0.17 },
            { label: 'Monto', width: 0.17, align: 'right' },
          ]);
          for (const receipt of receipts) {
            this.tableRow(doc, [
              { text: receipt.receiptNumber, width: 0.22 },
              {
                text: `${receipt.patient.firstName} ${receipt.patient.lastName}`,
                width: 0.44,
              },
              { text: methodLabel(receipt.method), width: 0.17 },
              {
                text: formatPdfMoney(receipt.amount, clinic.currencySymbol),
                width: 0.17,
                align: 'right',
              },
            ]);
          }
        }

        if (vouchers.length > 0) {
          this.sectionTitle(doc, 'Vales de caja');
          this.tableHeader(doc, [
            { label: 'Número', width: 0.22 },
            { label: 'Tipo', width: 0.2 },
            { label: 'Beneficiario', width: 0.4 },
            { label: 'Monto', width: 0.18, align: 'right' },
          ]);
          for (const voucher of vouchers) {
            this.tableRow(doc, [
              { text: voucher.voucherNumber, width: 0.22 },
              {
                text: VOUCHER_LABELS[voucher.type] ?? voucher.type,
                width: 0.2,
              },
              { text: voucher.beneficiary, width: 0.4 },
              {
                text: formatPdfMoney(voucher.amount, clinic.currencySymbol),
                width: 0.18,
                align: 'right',
              },
            ]);
          }
        }

        this.spacer(doc, doc.page.height < 500 ? 6 : 16);
        this.signatureLines(doc, [
          'Cajero / responsable',
          'Supervisor / auditor',
        ]);
      },
    );
  }

  // ───────────────────────────── Clínicos ─────────────────────────────

  async prescriptionPdf(clinicId: string, id: string): Promise<Buffer> {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id, medicalRecord: { clinicId } },
      include: {
        patient: true,
        doctor: { include: { profile: true } },
        medicalRecord: { include: { clinic: true } },
        items: { include: { product: true } },
      },
    });
    if (!prescription) throw new NotFoundException('Receta no encontrada');

    const clinic = prescription.medicalRecord.clinic;
    const qr = await this.qr(`${this.webUrl()}/prescriptions/${prescription.id}`);

    return this.render(
      {
        clinic,
        format: 'halfLetter',
        title: 'RECETA MÉDICA',
        subtitle: statusLabel(prescription.status),
      },
      async (doc) => {
        this.patientBlock(doc, prescription.patient);
        this.doctorBlock(doc, prescription.doctor, clinic);
        this.kv(
          doc,
          'Fecha',
          this.date(prescription.createdAt, clinic),
        );
        if (prescription.expiresAt) {
          this.kv(
            doc,
            'Vigente hasta',
            this.date(prescription.expiresAt, clinic),
          );
        }

        this.sectionTitle(doc, 'Medicamentos');
        this.tableHeader(doc, [
          { label: 'Medicamento', width: 0.36 },
          { label: 'Dosis', width: 0.18 },
          { label: 'Frecuencia', width: 0.2 },
          { label: 'Duración', width: 0.16 },
          { label: 'Cant.', width: 0.1, align: 'right' },
        ]);
        for (const item of prescription.items) {
          this.tableRow(doc, [
            { text: item.medicationName, width: 0.36 },
            { text: item.dosage, width: 0.18 },
            { text: item.frequency, width: 0.2 },
            { text: item.duration ?? '—', width: 0.16 },
            { text: String(item.quantity ?? 1), width: 0.1, align: 'right' },
          ]);
          if (item.instructions) {
            doc
              .fontSize(8)
              .fillColor(COLORS.muted)
              .text(`Indicaciones: ${item.instructions}`, {
                indent: 4,
              });
          }
        }

        if (prescription.notes) {
          this.kv(doc, 'Notas', prescription.notes);
        }

        this.spacer(doc, 24);
        this.signatureLines(doc, ['Firma y sello del médico']);
        await this.drawQr(doc, qr, 'Verificación');
      },
    );
  }

  async labOrderPdf(clinicId: string, id: string): Promise<Buffer> {
    const labOrder = await this.prisma.labOrder.findFirst({
      where: { id, clinicId },
      include: {
        clinic: true,
        patient: true,
        doctor: { include: { profile: true } },
        requestedBy: { select: { firstName: true, lastName: true } },
        collectedBy: { select: { firstName: true, lastName: true } },
        validatedBy: { select: { firstName: true, lastName: true } },
        deliveredBy: { select: { firstName: true, lastName: true } },
        items: {
          orderBy: { createdAt: 'asc' },
          include: {
            examType: {
              include: { analytes: { orderBy: { sortOrder: 'asc' } } },
            },
            results: true,
            corrections: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: {
                correctedBy: { select: { firstName: true, lastName: true } },
              },
            },
          },
        },
      },
    });
    if (!labOrder) throw new NotFoundException('Orden de laboratorio no encontrada');

    const clinic = labOrder.clinic;
    const qr = await this.qr(`${this.webUrl()}/lab-orders/${labOrder.id}`);
    const sourceLabel: Record<string, string> = {
      INTERNAL: 'Orden interna',
      EXTERNAL: 'Orden externa',
      DIRECT: 'Solicitud directa',
    };
    const priorityLabel: Record<string, string> = {
      ROUTINE: 'Rutina',
      URGENT: 'Urgente',
    };
    const flagLabel: Record<string, string> = {
      NORMAL: 'Normal',
      LOW: 'Bajo',
      HIGH: 'Alto',
      CRITICAL_LOW: 'Crítico bajo',
      CRITICAL_HIGH: 'Crítico alto',
      ABNORMAL: 'Anormal',
    };
    const fullName = (user?: { firstName?: string; lastName?: string } | null) =>
      user ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() : '';

    return this.render(
      {
        clinic,
        format: 'halfLetter',
        title: 'ORDEN Y RESULTADOS DE LABORATORIO',
        subtitle: `${labOrder.orderNumber} · ${statusLabel(labOrder.status)}`,
      },
      async (doc) => {
        this.patientBlock(doc, labOrder.patient);
        if (labOrder.doctor) {
          this.doctorBlock(doc, labOrder.doctor, clinic);
        } else if (labOrder.externalDoctorName || labOrder.externalClinicName) {
          this.kv(
            doc,
            'Médico / procedencia',
            [labOrder.externalDoctorName, labOrder.externalClinicName]
              .filter(Boolean)
              .join(' · '),
          );
        } else {
          this.kv(doc, 'Solicitud', 'Paciente directo');
        }
        this.kv(
          doc,
          'Origen y prioridad',
          `${sourceLabel[labOrder.source] ?? labOrder.source} · ${
            priorityLabel[labOrder.priority] ?? labOrder.priority
          }`,
        );
        this.kv(doc, 'Fecha de solicitud', this.date(labOrder.createdAt, clinic));
        if (labOrder.externalOrderReference) {
          this.kv(doc, 'Referencia externa', labOrder.externalOrderReference);
        }
        if (labOrder.collectedAt) {
          this.kv(
            doc,
            'Muestra tomada',
            `${this.date(labOrder.collectedAt, clinic)}${
              labOrder.collectedBy ? ` · ${fullName(labOrder.collectedBy)}` : ''
            }`,
          );
        }
        if (labOrder.validatedAt) {
          this.kv(
            doc,
            'Resultados validados',
            `${this.date(labOrder.validatedAt, clinic)}${
              labOrder.validatedBy ? ` · ${fullName(labOrder.validatedBy)}` : ''
            }`,
          );
        }
        if (labOrder.notes) this.kv(doc, 'Notas clínicas', labOrder.notes);
        if (labOrder.collectionNotes) {
          this.kv(doc, 'Observaciones de muestra', labOrder.collectionNotes);
        }

        for (const item of labOrder.items) {
          this.sectionTitle(
            doc,
            `${item.examName} (${statusLabel(item.status)})`,
          );
          if (item.sampleType) {
            doc
              .font('Helvetica')
              .fontSize(7.8)
              .fillColor(COLORS.muted)
              .text(`Muestra: ${item.sampleType}`);
          }
          const resultByAnalyte = new Map(
            item.results.map((result) => [result.analyteId, result]),
          );
          if (item.examType.analytes.length > 0) {
            this.tableHeader(doc, [
              { label: 'Analito', width: 0.32 },
              { label: 'Resultado', width: 0.18 },
              { label: 'Unidad', width: 0.13 },
              { label: 'Referencia', width: 0.24 },
              { label: 'Estado', width: 0.13 },
            ]);
            for (const analyte of item.examType.analytes) {
              const result = resultByAnalyte.get(analyte.id);
              const value =
                result?.valueText ??
                (result?.valueNumeric !== null &&
                result?.valueNumeric !== undefined
                  ? String(result.valueNumeric)
                  : 'Pendiente');
              this.tableRow(doc, [
                { text: analyte.name, width: 0.32 },
                { text: value, width: 0.18 },
                { text: result?.unit ?? analyte.unit ?? '—', width: 0.13 },
                {
                  text:
                    result?.referenceText ??
                    analyte.referenceText ??
                    '—',
                  width: 0.24,
                },
                {
                  text: result?.flag ? flagLabel[result.flag] ?? result.flag : '—',
                  width: 0.13,
                },
              ]);
            }
          } else {
            const result = item.results[0];
            this.kv(
              doc,
              'Resultado',
              result?.valueText ??
                (result?.valueNumeric ? String(result.valueNumeric) : 'Pendiente'),
            );
          }
          if (item.resultNotes) {
            doc
              .font('Helvetica')
              .fontSize(8)
              .fillColor(COLORS.muted)
              .text(`Observaciones: ${item.resultNotes}`, { indent: 4 });
          }
          const lastCorrection = item.corrections[0];
          if (lastCorrection) {
            doc
              .font('Helvetica')
              .fontSize(7.5)
              .fillColor('#B45309')
              .text(
                `Resultado corregido (${this.date(lastCorrection.createdAt, clinic)}${
                  lastCorrection.correctedBy
                    ? ` · ${fullName(lastCorrection.correctedBy)}`
                    : ''
                }): ${lastCorrection.reason}`,
                { indent: 4 },
              );
          }
        }

        this.spacer(doc, 24);
        this.signatureLines(
          doc,
          labOrder.doctor
            ? ['Médico solicitante', 'Responsable de laboratorio']
            : ['Responsable de laboratorio'],
        );
        await this.drawQr(doc, qr, 'Verificación');
      },
    );
  }

  async imagingOrderPdf(clinicId: string, id: string): Promise<Buffer> {
    const imagingOrder = await this.prisma.imagingOrder.findFirst({
      where: { id, clinicId },
      include: {
        clinic: true,
        patient: true,
        doctor: { include: { profile: true } },
        requestedBy: { select: { firstName: true, lastName: true } },
        validatedBy: { select: { firstName: true, lastName: true } },
        deliveredBy: { select: { firstName: true, lastName: true } },
        items: {
          orderBy: { createdAt: 'asc' },
          include: {
            studyType: {
              select: { name: true, category: true, bodyPart: true },
            },
            performedBy: { select: { firstName: true, lastName: true } },
            corrections: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: {
                correctedBy: { select: { firstName: true, lastName: true } },
              },
            },
          },
        },
      },
    });
    if (!imagingOrder) {
      throw new NotFoundException('Orden de imagenología no encontrada');
    }

    const clinic = imagingOrder.clinic;
    const qr = await this.qr(`${this.webUrl()}/imaging-orders/${imagingOrder.id}`);
    const sourceLabel: Record<string, string> = {
      INTERNAL: 'Orden interna',
      EXTERNAL: 'Orden externa',
      DIRECT: 'Solicitud directa',
    };
    const priorityLabel: Record<string, string> = {
      ROUTINE: 'Rutina',
      URGENT: 'Urgente',
    };
    const statusLabelMap: Record<string, string> = {
      REQUESTED: 'Solicitada',
      IN_PROGRESS: 'En proceso',
      COMPLETED: 'Completada',
      CANCELLED: 'Anulada',
    };
    const itemStatusLabel: Record<string, string> = {
      PENDING: 'Pendiente',
      ACQUIRED: 'Realizado',
      VALIDATED: 'Validado',
    };
    const modalityLabel: Record<string, string> = {
      X_RAY: 'Rayos X',
      ULTRASOUND: 'Ecografía',
      CT: 'Tomografía',
      MRI: 'Resonancia magnética',
      MAMMOGRAPHY: 'Mamografía',
      FLUOROSCOPY: 'Fluoroscopía',
      OTHER: 'Otro',
    };
    const fullName = (user?: { firstName?: string; lastName?: string } | null) =>
      user ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() : '';

    return this.render(
      {
        clinic,
        format: 'halfLetter',
        title: 'INFORME DE IMAGENOLOGÍA',
        subtitle: `${imagingOrder.orderNumber} · ${
          statusLabelMap[imagingOrder.status] ?? imagingOrder.status
        }`,
      },
      async (doc) => {
        this.patientBlock(doc, imagingOrder.patient);
        if (imagingOrder.doctor) {
          this.doctorBlock(doc, imagingOrder.doctor, clinic);
        } else if (
          imagingOrder.externalDoctorName ||
          imagingOrder.externalClinicName
        ) {
          this.kv(
            doc,
            'Médico / procedencia',
            [
              imagingOrder.externalDoctorName,
              imagingOrder.externalClinicName,
            ]
              .filter(Boolean)
              .join(' · '),
          );
        } else {
          this.kv(doc, 'Solicitud', 'Paciente directo');
        }
        this.kv(
          doc,
          'Origen y prioridad',
          `${sourceLabel[imagingOrder.source] ?? imagingOrder.source} · ${
            priorityLabel[imagingOrder.priority] ?? imagingOrder.priority
          }`,
        );
        this.kv(
          doc,
          'Fecha de solicitud',
          this.date(imagingOrder.createdAt, clinic),
        );
        if (imagingOrder.externalOrderReference) {
          this.kv(
            doc,
            'Referencia externa',
            imagingOrder.externalOrderReference,
          );
        }
        if (imagingOrder.clinicalIndication) {
          this.kv(doc, 'Indicación clínica', imagingOrder.clinicalIndication);
        }
        if (imagingOrder.notes) {
          this.kv(doc, 'Notas', imagingOrder.notes);
        }
        if (imagingOrder.validatedAt) {
          this.kv(
            doc,
            'Informe validado',
            `${this.date(imagingOrder.validatedAt, clinic)}${
              imagingOrder.validatedBy
                ? ` · ${fullName(imagingOrder.validatedBy)}`
                : ''
            }`,
          );
        }
        if (imagingOrder.deliveredAt) {
          this.kv(
            doc,
            'Entregado',
            `${this.date(imagingOrder.deliveredAt, clinic)}${
              imagingOrder.deliveredBy
                ? ` · ${fullName(imagingOrder.deliveredBy)}`
                : ''
            }`,
          );
        }

        for (const item of imagingOrder.items) {
          this.sectionTitle(
            doc,
            `${item.studyName} (${itemStatusLabel[item.status] ?? item.status})`,
          );
          doc
            .font('Helvetica')
            .fontSize(7.8)
            .fillColor(COLORS.muted)
            .text(
              [
                `Modalidad: ${modalityLabel[item.modality] ?? item.modality}`,
                item.bodyPart ? `Región: ${item.bodyPart}` : null,
                `Código: ${item.studyCode}`,
              ]
                .filter(Boolean)
                .join(' · '),
            );
          if (item.performedAt) {
            doc
              .font('Helvetica')
              .fontSize(7.8)
              .fillColor(COLORS.muted)
              .text(
                `Realizado: ${this.date(item.performedAt, clinic)}${
                  item.performedBy ? ` · ${fullName(item.performedBy)}` : ''
                }`,
              );
          }
          if (item.technique) this.kv(doc, 'Técnica', item.technique);
          if (item.findings) this.kv(doc, 'Hallazgos', item.findings);
          if (item.impression) {
            this.kv(doc, 'Impresión diagnóstica', item.impression);
          }
          if (item.recommendation) {
            this.kv(doc, 'Recomendaciones', item.recommendation);
          }
          if (item.reportNotes) {
            this.kv(doc, 'Observaciones', item.reportNotes);
          }
          if (item.externalStudyUrl) {
            this.kv(doc, 'Enlace de imágenes', item.externalStudyUrl);
          }
          if (item.status !== 'VALIDATED') {
            doc
              .font('Helvetica-Bold')
              .fontSize(7.8)
              .fillColor('#B45309')
              .text('Informe pendiente de validación.', { indent: 4 });
          }
          const lastCorrection = item.corrections[0];
          if (lastCorrection) {
            doc
              .font('Helvetica')
              .fontSize(7.5)
              .fillColor('#B45309')
              .text(
                `Informe corregido (${this.date(
                  lastCorrection.createdAt,
                  clinic,
                )}${
                  lastCorrection.correctedBy
                    ? ` · ${fullName(lastCorrection.correctedBy)}`
                    : ''
                }): ${lastCorrection.reason}`,
                { indent: 4 },
              );
          }
        }

        this.spacer(doc, 24);
        this.signatureLines(
          doc,
          imagingOrder.doctor
            ? ['Médico solicitante', 'Responsable de imagenología']
            : ['Responsable de imagenología'],
        );
        await this.drawQr(doc, qr, 'Verificación');
      },
    );
  }

  async medicalRecordPdf(clinicId: string, id: string): Promise<Buffer> {
    const record = await this.prisma.medicalRecord.findFirst({
      where: { id, clinicId },
      include: {
        clinic: true,
        patient: true,
        doctor: { include: { profile: true } },
        diagnoses: { include: { cie10Code: true } },
      },
    });
    if (!record) throw new NotFoundException('Historia clínica no encontrada');

    const clinic = record.clinic;
    const qr = await this.qr(`${this.webUrl()}/medical-records/${record.id}`);

    return this.render(
      {
        clinic,
        format: 'a4',
        title: 'INFORME CLÍNICO',
        subtitle: record.signedAt ? 'Firmado' : 'Borrador',
      },
      async (doc) => {
        this.patientBlock(doc, record.patient);
        this.doctorBlock(doc, record.doctor, clinic);
        this.kv(doc, 'Fecha de atención', this.date(record.visitDate, clinic));
        if (record.reason) this.kv(doc, 'Motivo', record.reason);

        const vitals = record.vitalSigns as Record<string, unknown> | null;
        if (vitals && typeof vitals === 'object') {
          this.sectionTitle(doc, 'Signos vitales');
          const entries = Object.entries(vitals).filter(
            ([, value]) => value !== null && value !== undefined && value !== '',
          );
          if (entries.length === 0) {
            doc.fontSize(9).fillColor(COLORS.muted).text('Sin registro.');
          } else {
            for (const [key, value] of entries) {
              this.kv(doc, VITAL_LABELS[key] ?? key, String(value), true);
            }
          }
        }

        if (record.anamnesis) this.kv(doc, 'Anamnesis', record.anamnesis);
        if (record.personalHistory) {
          this.kv(doc, 'Antecedentes personales', record.personalHistory);
        }
        if (record.familyHistory) {
          this.kv(doc, 'Antecedentes familiares', record.familyHistory);
        }
        if (record.allergies) this.kv(doc, 'Alergias', record.allergies);
        if (record.medications) {
          this.kv(doc, 'Medicación habitual', record.medications);
        }
        if (record.physicalExam) {
          this.kv(doc, 'Examen físico', record.physicalExam);
        }

        if (record.diagnoses.length > 0) {
          this.sectionTitle(doc, 'Diagnósticos CIE-10');
          for (const diagnosis of record.diagnoses) {
            const label = diagnosis.cie10Code
              ? `${diagnosis.cie10Code.code} — ${diagnosis.cie10Code.description}`
              : diagnosis.cie10CodeId;
            this.kv(
              doc,
              diagnosis.isPrimary ? 'Principal' : 'Secundario',
              label,
            );
          }
        }

        if (record.treatment) this.kv(doc, 'Tratamiento', record.treatment);
        if (record.notes) this.kv(doc, 'Notas', record.notes);

        this.spacer(doc, 20);
        if (record.signedAt) {
          this.kv(
            doc,
            'Firmado el',
            this.date(record.signedAt, clinic),
          );
        }
        this.signatureLines(doc, ['Firma y sello del médico']);
        await this.drawQr(doc, qr, 'Verificación');
      },
    );
  }

  // ───────────────────────────── Infraestructura ─────────────────────────────

  private async render(
    options: PdfOptions,
    content: (doc: Doc) => void | Promise<void>,
  ): Promise<Buffer> {
    const isTicket = options.format === 'ticket80';
    const isHalfLetter = options.format === 'halfLetter';
    const doc = new PDFDocument({
      size: isTicket ? [226.77, 720] : isHalfLetter ? [612, 396] : 'A4',
      margins: isTicket
        ? { top: 18, bottom: 34, left: 16, right: 16 }
        : isHalfLetter
          ? { top: 18, bottom: 30, left: 30, right: 30 }
          : { top: 48, bottom: 64, left: 48, right: 48 },
      bufferPages: true,
      info: {
        Title: `${options.title} ${options.subtitle ?? ''}`.trim(),
        Author: options.clinic.name,
        Creator: 'Poli-ERP',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const completed = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    this.header(doc, options);
    await content(doc);
    this.footer(doc, options);
    doc.end();
    return completed;
  }

  private brandLogo(): Buffer | null {
    if (this.brandLogoCache !== undefined) return this.brandLogoCache;
    const file = join(__dirname, '../../assets/brand/logo.png');
    this.brandLogoCache = existsSync(file) ? readFileSync(file) : null;
    return this.brandLogoCache;
  }

  private header(doc: Doc, options: PdfOptions) {
    const clinic = options.clinic;
    const margin = doc.page.margins.left;
    const width = doc.page.width - margin * 2;
    const compact = doc.page.width < 480 || doc.page.height < 500;

    if (options.format === 'ticket80') {
      const ticketLogo = this.brandLogo();
      if (ticketLogo) {
        const logoWidth = 112;
        doc.image(
          ticketLogo,
          (doc.page.width - logoWidth) / 2,
          doc.y,
          { width: logoWidth },
        );
        doc.y += 38;
      } else {
        doc
          .font('Helvetica-Bold')
          .fontSize(11)
          .fillColor(COLORS.primary)
          .text(clinic.name, { align: 'center' });
      }
      const details = [
        clinic.legalName,
        clinic.nit ? `NIT: ${clinic.nit}` : null,
        clinic.address,
        clinic.city,
        clinic.phone ? `Tel: ${clinic.phone}` : null,
      ].filter(Boolean);
      if (details.length) {
        doc
          .font('Helvetica')
          .fontSize(7)
          .fillColor(COLORS.muted)
          .text(details.join(' · '), { align: 'center' });
      }
      doc
        .moveDown(0.4)
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor(COLORS.accent)
        .text(options.title, { align: 'center' });
      if (options.subtitle) {
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(COLORS.primary)
          .text(options.subtitle, { align: 'center' });
      }
      this.rule(doc);
      return;
    }

    const logoY = doc.y;
    const brandLogo = this.brandLogo();
    const details = [
      clinic.legalName,
      clinic.nit ? `NIT: ${clinic.nit}` : null,
      clinic.address,
      clinic.city,
      clinic.phone ? `Tel: ${clinic.phone}` : null,
    ].filter(Boolean);

    if (brandLogo) {
      const logoWidth = compact ? 76 : 128;
      doc.image(brandLogo, margin, logoY, { width: logoWidth });
      const detailsX = margin + logoWidth + 16;
      if (details.length) {
        doc
          .font('Helvetica')
          .fontSize(compact ? 6.8 : 8)
          .fillColor(COLORS.muted)
          .text(details.join(' · '), detailsX, logoY + 10, {
            width: width - logoWidth - 16,
            align: 'right',
          });
      }
      doc.y = logoY + (compact ? 38 : 56);
    } else {
      const logoSize = compact ? 30 : 38;
      const logoX = margin;
      doc
        .roundedRect(logoX, logoY, logoSize, logoSize, 6)
        .fill(COLORS.accent);
      doc
        .font('Helvetica-Bold')
        .fontSize(18)
        .fillColor('#ffffff')
        .text(clinic.name.charAt(0).toUpperCase(), logoX, logoY + 9, {
          width: logoSize,
          align: 'center',
        });

      doc
        .font('Helvetica-Bold')
        .fontSize(15)
        .fillColor(COLORS.primary)
        .text(clinic.name, margin + logoSize + 12, logoY, {
          width: width - logoSize - 12,
        });
      if (details.length) {
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(COLORS.muted)
          .text(details.join(' · '), margin + logoSize + 12, logoY + 19, {
            width: width - logoSize - 12,
          });
      }

      doc.y = logoY + logoSize + 8;
    }
    doc
      .font('Helvetica-Bold')
      .fontSize(compact ? 10.5 : 13)
      .fillColor(COLORS.accent)
      .text(options.title, { align: 'right' });
    if (options.subtitle) {
      doc
        .font('Helvetica')
        .fontSize(compact ? 8.5 : 10)
        .fillColor(COLORS.primary)
        .text(options.subtitle, { align: 'right' });
    }
    this.rule(doc);
  }

  private footer(doc: Doc, options: PdfOptions) {
    const range = doc.bufferedPageRange();
    for (let index = 0; index < range.count; index += 1) {
      doc.switchToPage(range.start + index);
      const oldBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const y = doc.page.height - 34;
      doc
        .font('Helvetica')
        .fontSize(7)
        .fillColor(COLORS.muted)
        .text(options.clinic.nonFiscalFooter, doc.page.margins.left, y, {
          width: doc.page.width - doc.page.margins.left * 2,
          align: 'center',
        });
      if (options.format === 'a4') {
        doc.text(
          `Página ${index + 1} de ${range.count}`,
          doc.page.margins.left,
          y + 10,
          {
            width: doc.page.width - doc.page.margins.left * 2,
            align: 'center',
          },
        );
      }
      doc.page.margins.bottom = oldBottom;
    }
    doc.flushPages();
  }

  private patientBlock(
    doc: Doc,
    patient: {
      firstName: string;
      lastName: string;
      dni?: string | null;
      birthDate?: Date | null;
      phone?: string | null;
    },
  ) {
    this.kv(doc, 'Paciente', `${patient.firstName} ${patient.lastName}`, true);
    if (patient.dni) this.kv(doc, 'CI', patient.dni);
    if (patient.birthDate) {
      this.kv(doc, 'Fecha de nacimiento', this.shortDate(patient.birthDate));
    }
    if (patient.phone) this.kv(doc, 'Teléfono', patient.phone);
  }

  private doctorBlock(
    doc: Doc,
    doctor: {
      firstName: string;
      lastName: string;
      profile?: { licenseNumber?: string | null; title?: string | null } | null;
    },
    clinic: ClinicInfo,
  ) {
    this.sectionTitle(doc, 'Profesional');
    this.kv(
      doc,
      'Médico',
      `${doctor.firstName} ${doctor.lastName}`,
      true,
    );
    if (doctor.profile?.title) {
      this.kv(doc, 'Especialidad / título', doctor.profile.title);
    }
    if (doctor.profile?.licenseNumber) {
      this.kv(doc, 'Matrícula profesional', doctor.profile.licenseNumber);
    }
    this.kv(doc, 'Fecha de emisión', this.date(new Date(), clinic));
  }

  private infoCard(
    doc: Doc,
    cells: Array<{ label: string; value: string; span?: number }>,
    columns = 3,
  ) {
    if (cells.length === 0) return;

    const margin = doc.page.margins.left;
    const width = doc.page.width - margin * 2;
    const compact = doc.page.height < 500;
    const padding = compact ? 5 : 8;
    const gap = compact ? 4 : 6;
    const rowHeight = compact ? 24 : 30;
    const columnWidth =
      (width - padding * 2 - gap * (columns - 1)) / columns;

    let row = 0;
    let column = 0;
    let maxRow = 0;
    const layout = cells.map((cell) => {
      const span = Math.min(cell.span ?? 1, columns);
      if (column + span > columns) {
        row += 1;
        column = 0;
      }
      const item = {
        ...cell,
        span,
        row,
        column,
        x: margin + padding + column * (columnWidth + gap),
        y: 0,
        width: columnWidth * span + gap * (span - 1),
      };
      maxRow = Math.max(maxRow, row);
      column += span;
      if (column >= columns) {
        column = 0;
        row += 1;
      }
      return item;
    });

    const rows = maxRow + 1;
    const height = padding * 2 + rows * rowHeight;
    this.ensureSpace(doc, height + 10);

    const top = doc.y;
    doc
      .roundedRect(margin, top, width, height, 5)
      .fillAndStroke('#F7F7F8', COLORS.line);

    for (const cell of layout) {
      const y = top + padding + cell.row * rowHeight;
      doc
        .font('Helvetica-Bold')
        .fontSize(6.2)
        .fillColor(COLORS.muted)
        .text(cell.label.toUpperCase(), cell.x, y, {
          width: cell.width,
          characterSpacing: 0.3,
        });
      doc
        .font('Helvetica')
        .fontSize(compact ? 7.6 : 8.2)
        .fillColor(COLORS.primary)
        .text(cell.value || '—', cell.x, y + (compact ? 7 : 9), {
          width: cell.width,
          lineGap: 0.5,
        });
    }

    doc.y = top + height + (compact ? 6 : 10);
  }

  private kvColumn(
    doc: Doc,
    label: string,
    value: string,
    x: number,
    y: number,
    width: number,
  ) {
    doc
      .font('Helvetica-Bold')
      .fontSize(6.8)
      .fillColor(COLORS.muted)
      .text(label.toUpperCase(), x, y, { width, characterSpacing: 0.3 });
    doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.primary);
    const height = doc.heightOfString(value, { width, lineGap: 1 });
    doc.text(value, x, y + 10, { width, lineGap: 1 });
    return 10 + height + 4;
  }

  private sectionTitle(doc: Doc, title: string) {
    const compact = doc.page.width < 480 || doc.page.height < 500;
    this.spacer(doc, compact ? 2 : 6);
    doc
      .font('Helvetica-Bold')
      .fontSize(compact ? 8.2 : 10)
      .fillColor(COLORS.accent)
      .text(title.toUpperCase());
    this.rule(doc, COLORS.line);
  }

  private kv(
    doc: Doc,
    label: string,
    value: string,
    inline = false,
  ) {
    this.ensureSpace(doc, 16);
    const compact = doc.page.width < 480 || doc.page.height < 500;
    doc
      .font('Helvetica-Bold')
      .fontSize(compact ? 7.8 : 8.5)
      .fillColor(COLORS.muted);
    if (inline) {
      doc.text(`${label}: `, { continued: true });
      doc.font('Helvetica').fillColor(COLORS.primary).text(value);
    } else {
      doc.text(label);
      doc
        .font('Helvetica')
        .fontSize(compact ? 8.7 : 9.5)
        .fillColor(COLORS.primary)
        .text(value);
    }
  }

  private highlightBox(doc: Doc, label: string, value: string) {
    const compact = doc.page.height < 500;
    const boxHeight = compact ? 28 : 34;
    this.ensureSpace(doc, boxHeight + 8);
    const margin = doc.page.margins.left;
    const width = doc.page.width - margin * 2;
    const y = doc.y + 3;
    doc.roundedRect(margin, y, width, boxHeight, 4).fill('#FDF2F2');
    doc
      .font('Helvetica-Bold')
      .fontSize(compact ? 6.8 : 8)
      .fillColor(COLORS.muted)
      .text(label, margin + 10, y + (compact ? 3 : 6), { width: width - 20 });
    doc
      .font('Helvetica-Bold')
      .fontSize(compact ? 11.5 : 14)
      .fillColor(COLORS.accent)
      .text(value, margin + 10, y + (compact ? 9 : 15), {
        width: width - 20,
      });
    doc.y = y + boxHeight + 3;
  }

  private totalRow(doc: Doc, label: string, value: string) {
    const compact = doc.page.height < 500;
    const rowHeight = compact ? 11 : 14;
    this.ensureSpace(doc, rowHeight);
    const margin = doc.page.margins.left;
    const width = doc.page.width - margin * 2;
    const y = doc.y;
    doc
      .font('Helvetica')
      .fontSize(compact ? 8.2 : 9)
      .fillColor(COLORS.muted)
      .text(label, margin, y, { width: width * 0.7 });
    doc
      .font('Helvetica-Bold')
      .fontSize(compact ? 8.2 : 9)
      .fillColor(COLORS.primary)
      .text(value, margin + width * 0.7, y, {
        width: width * 0.3,
        align: 'right',
      });
    doc.y = y + rowHeight;
  }

  private tableHeader(
    doc: Doc,
    columns: Array<{
      label: string;
      width: number;
      align?: 'left' | 'right' | 'center';
    }>,
  ) {
    const compact = doc.page.width < 480 || doc.page.height < 500;
    this.ensureSpace(doc, compact ? 16 : 20);
    const margin = doc.page.margins.left;
    const total = doc.page.width - margin * 2;
    const y = doc.y;
    let x = margin;
    for (const column of columns) {
      const width = total * column.width;
      doc
        .font('Helvetica-Bold')
        .fontSize(compact ? 6.5 : 7.5)
        .fillColor(COLORS.muted)
        .text(column.label.toUpperCase(), x, y, {
          width,
          align: column.align ?? 'left',
        });
      x += width;
    }
    this.rule(doc, COLORS.line);
    doc.y = Math.max(doc.y, y + (compact ? 10 : 12));
  }

  private tableRow(
    doc: Doc,
    columns: Array<{
      text: string;
      width: number;
      align?: 'left' | 'right' | 'center';
    }>,
    bold = false,
  ) {
    const compact = doc.page.width < 480 || doc.page.height < 500;
    this.ensureSpace(doc, compact ? 14 : 18);
    const margin = doc.page.margins.left;
    const total = doc.page.width - margin * 2;
    const y = doc.y;
    let x = margin;
    let height = 0;
    for (const column of columns) {
      const width = total * column.width;
      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(compact ? 7.2 : 8.5)
        .fillColor(COLORS.primary);
      const textHeight = doc.heightOfString(column.text, {
        width,
        align: column.align ?? 'left',
      });
      doc.text(column.text, x, y, {
        width,
        align: column.align ?? 'left',
      });
      height = Math.max(height, textHeight);
      x += width;
    }
    doc.y = y + height + (compact ? 3 : 4);
  }

  private signatureLines(doc: Doc, labels: string[]) {
    const compact = doc.page.height < 500;
    this.ensureSpace(doc, compact ? 42 : 60);
    const margin = doc.page.margins.left;
    const width = doc.page.width - margin * 2;
    const columnWidth = width / labels.length;
    const y = doc.y + (compact ? 16 : 30);
    labels.forEach((label, index) => {
      const x = margin + columnWidth * index + 12;
      const lineWidth = columnWidth - 24;
      doc
        .moveTo(x, y)
        .lineTo(x + lineWidth, y)
        .strokeColor(COLORS.line)
        .stroke();
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(COLORS.muted)
        .text(label, x, y + 4, { width: lineWidth, align: 'center' });
    });
    doc.y = y + (compact ? 16 : 26);
  }

  private async drawQr(doc: Doc, buffer: Buffer, label: string) {
    this.ensureSpace(doc, 70);
    const margin = doc.page.margins.left;
    const y = doc.y + 6;
    doc.image(buffer, margin, y, { width: 56 });
    doc
      .font('Helvetica')
      .fontSize(7)
      .fillColor(COLORS.muted)
      .text(label, margin + 62, y + 22, { width: 140 });
    doc.y = y + 60;
  }

  private watermark(doc: Doc, text: string) {
    const margin = doc.page.margins.left;
    const width = doc.page.width - margin * 2;
    doc.save();
    doc.opacity(0.18);
    doc
      .font('Helvetica-Bold')
      .fontSize(58)
      .fillColor(COLORS.danger)
      .text(text, margin, doc.page.height / 2 - 30, {
        width,
        align: 'center',
      });
    doc.restore();
  }

  private rule(doc: Doc, color = COLORS.primary) {
    const margin = doc.page.margins.left;
    const width = doc.page.width - margin * 2;
    const y = doc.y + 3;
    doc
      .moveTo(margin, y)
      .lineTo(margin + width, y)
      .strokeColor(color)
      .lineWidth(0.6)
      .stroke();
    doc.y = y + 6;
  }

  private spacer(doc: Doc, height: number) {
    doc.y += height;
  }

  private ensureSpace(doc: Doc, needed: number) {
    const limit = doc.page.height - doc.page.margins.bottom - 12;
    if (doc.y + needed > limit) {
      doc.addPage();
    }
  }

  private date(value: Date, clinic: ClinicInfo) {
    return value.toLocaleString('es-BO', {
      timeZone: clinic.timezone,
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  }

  private shortDate(value: Date) {
    return value.toLocaleDateString('es-BO', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  }

  private compactDateTime(value: Date, clinic: ClinicInfo) {
    const date = value.toLocaleDateString('es-BO', {
      timeZone: clinic.timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const time = value.toLocaleTimeString('es-BO', {
      timeZone: clinic.timezone,
      hour: '2-digit',
      minute: '2-digit',
    });
    return `${date} ${time}`;
  }

  private jsonSummary(value: unknown): string {
    if (value === null || value === undefined) return '—';
    if (typeof value !== 'object') return String(value);
    return Object.entries(value as Record<string, unknown>)
      .map(([key, val]) => `${key}: ${String(val)}`)
      .join(' · ');
  }

  private async qr(content: string): Promise<Buffer> {
    return QRCode.toBuffer(content, { width: 240, margin: 1 });
  }

  private webUrl(): string {
    return this.config.get<string>('WEB_URL') ?? 'http://localhost:3000';
  }
}
