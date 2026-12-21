import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  JournalEntryStatus,
  JournalSourceType,
  Prisma,
  ReceiptStatus,
} from '@poli-erp/database';
import {
  AccountingReportOptions,
  AccountingReportSection,
  PdfService,
  formatPdfMoney,
} from '../../shared/pdf/pdf.service';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { AccountingReportsService } from './reports.service';
import { ExportReportQueryDto } from './dto/reports.dto';

interface ExportResult {
  buffer: Buffer;
  filename: string;
  contentType: string;
}

const PDF_CONTENT_TYPE = 'application/pdf';
const XLSX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const fileSlug = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const dateText = (value: Date | string) => {
  const date = typeof value === 'string' ? new Date(value) : value;
  return date.toISOString().slice(0, 10);
};

const moneyText = (value: unknown) => formatPdfMoney(value);

const CATEGORY_LABELS: Record<string, string> = {
  INCOME: 'CI - Ingreso',
  EXPENSE: 'CE - Egreso',
  TRANSFER: 'CT - Traspaso',
};

const RECEIVABLE_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Abierto',
  PARTIAL: 'Parcial',
  PAID: 'Pagado',
  OVERDUE: 'Vencido',
  CANCELLED: 'Cancelado',
};

const RECEIPT_STATUS_LABELS: Record<string, string> = {
  ISSUED: 'Emitido',
  VOIDED: 'Anulado',
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Efectivo',
  CARD: 'Tarjeta',
  TRANSFER: 'Transferencia',
  QR: 'QR',
  INSURANCE: 'Seguro',
  MIXED: 'Mixto',
};

const CASH_VOUCHER_TYPE_LABELS: Record<string, string> = {
  INCOME: 'Ingreso',
  EXPENSE: 'Egreso',
  REFUND: 'Devolución',
};

const dateRange = (start?: string, end?: string) => {
  if (!start && !end) return undefined;
  const endDate = end ? new Date(end) : undefined;
  if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(end ?? '')) {
    endDate.setUTCHours(23, 59, 59, 999);
  }
  return {
    ...(start && { gte: new Date(start) }),
    ...(endDate && { lte: endDate }),
  };
};

const STATEMENT_COLUMNS = [
  { header: 'Código', width: 0.18 },
  { header: 'Cuenta', width: 0.57 },
  { header: 'Importe', width: 0.25, align: 'right' as const },
];

@Injectable()
export class AccountingExportService {
  constructor(
    private reports: AccountingReportsService,
    private pdf: PdfService,
    private prisma: PrismaService,
  ) {}

  async export(clinicId: string, query: ExportReportQueryDto): Promise<ExportResult> {
    const report = await this.build(clinicId, query);
    const referenceDate =
      query.type === 'closing-summary'
        ? new Date(Date.UTC(this.resolveYear(query), 11, 31))
        : query.asOf ?? query.end ?? new Date();
    const filename = `${fileSlug(report.title)}-${dateText(referenceDate)}.${query.format}`;

    if (query.format === 'pdf') {
      return {
        buffer: await this.pdf.accountingReportPdf(clinicId, report),
        filename,
        contentType: PDF_CONTENT_TYPE,
      };
    }

    return {
      buffer: await this.toXlsx(report),
      filename,
      contentType: XLSX_CONTENT_TYPE,
    };
  }

  private async build(
    clinicId: string,
    query: ExportReportQueryDto,
  ): Promise<AccountingReportOptions> {
    switch (query.type) {
      case 'general-ledger':
        return this.buildGeneralLedger(clinicId, query);
      case 'trial-balance':
        return this.buildTrialBalance(clinicId, query);
      case 'income-statement':
        return this.buildIncomeStatement(clinicId, query);
      case 'balance-sheet':
        return this.buildBalanceSheet(clinicId, query);
      case 'journal-book':
        return this.buildJournalBook(clinicId, query);
      case 'closing-summary':
        return this.buildClosingSummary(clinicId, query);
      case 'receivables':
        return this.buildReceivables(clinicId);
      case 'payables':
        return this.buildPayables(clinicId);
      case 'receivables-aging':
        return this.buildAging(clinicId, 'receivable', query);
      case 'payables-aging':
        return this.buildAging(clinicId, 'payable', query);
      case 'receipts':
        return this.buildReceipts(clinicId, query);
      case 'cash-vouchers':
        return this.buildCashVouchers(clinicId, query);
      default:
        throw new BadRequestException('Tipo de reporte no soportado');
    }
  }

  private resolveYear(query: ExportReportQueryDto): number {
    if (query.year) {
      const year = Number(query.year);
      if (Number.isInteger(year) && year >= 2000 && year <= 2100) {
        return year;
      }
      throw new BadRequestException('El año debe ser un número entre 2000 y 2100');
    }
    const reference = query.end ?? query.asOf ?? query.start;
    if (reference) return new Date(reference).getUTCFullYear();
    return new Date().getUTCFullYear();
  }

  private async buildGeneralLedger(
    clinicId: string,
    query: ExportReportQueryDto,
  ): Promise<AccountingReportOptions> {
    if (!query.accountId) {
      throw new BadRequestException(
        'El Libro Mayor requiere el parámetro accountId',
      );
    }
    const { data } = await this.reports.generalLedger(clinicId, {
      accountId: query.accountId,
      start: query.start,
      end: query.end,
    });

    return {
      title: 'Libro Mayor',
      subtitle: `${data.account.code} ${data.account.name}`,
      meta: [
        { label: 'Cuenta', value: `${data.account.code} ${data.account.name}` },
        {
          label: 'Período',
          value: `${dateText(data.start)} al ${dateText(data.end)}`,
        },
        { label: 'Saldo anterior', value: moneyText(data.openingBalance) },
        { label: 'Saldo final', value: moneyText(data.closingBalance) },
      ],
      sections: [
        {
          title: 'Movimientos',
          columns: [
            { header: 'Fecha', width: 0.12 },
            { header: 'Comprobante', width: 0.16 },
            { header: 'Descripción', width: 0.38 },
            { header: 'Debe', width: 0.11, align: 'right' },
            { header: 'Haber', width: 0.11, align: 'right' },
            { header: 'Saldo', width: 0.12, align: 'right' },
          ],
          rows: data.rows.map((row) => ({
            cells: [
              dateText(row.date),
              row.entryNumber,
              row.description ?? '',
              moneyText(row.debit),
              moneyText(row.credit),
              moneyText(row.balance),
            ],
          })),
          totals: [
            'TOTALES',
            '',
            '',
            moneyText(data.totalDebit),
            moneyText(data.totalCredit),
            moneyText(data.closingBalance),
          ],
        },
      ],
    };
  }

  private async buildTrialBalance(
    clinicId: string,
    query: ExportReportQueryDto,
  ): Promise<AccountingReportOptions> {
    const { data } = await this.reports.trialBalance(clinicId, {
      start: query.start,
      end: query.end,
      costCenterId: query.costCenterId,
    });

    return {
      title: 'Balance de Sumas y Saldos',
      subtitle: `${dateText(data.start)} al ${dateText(data.end)}`,
      meta: [
        {
          label: 'Período',
          value: `${dateText(data.start)} al ${dateText(data.end)}`,
        },
        { label: 'Cuadrado', value: data.balanced ? 'Sí' : 'No' },
      ],
      sections: [
        {
          title: 'Sumas y saldos por cuenta',
          columns: [
            { header: 'Código', width: 0.12 },
            { header: 'Cuenta', width: 0.38 },
            { header: 'Debe', width: 0.12, align: 'right' },
            { header: 'Haber', width: 0.12, align: 'right' },
            { header: 'Saldo deudor', width: 0.13, align: 'right' },
            { header: 'Saldo acreedor', width: 0.13, align: 'right' },
          ],
          rows: data.rows.map((row) => ({
            cells: [
              row.code,
              row.name,
              moneyText(row.debit),
              moneyText(row.credit),
              moneyText(row.balanceDebit),
              moneyText(row.balanceCredit),
            ],
          })),
          totals: [
            'TOTALES',
            '',
            moneyText(data.totals.debit),
            moneyText(data.totals.credit),
            moneyText(data.totals.balanceDebit),
            moneyText(data.totals.balanceCredit),
          ],
        },
      ],
      notes: data.balanced
        ? ['El balance de sumas y saldos cuadra.']
        : ['ADVERTENCIA: el balance de sumas y saldos no cuadra.'],
    };
  }

  private async buildIncomeStatement(
    clinicId: string,
    query: ExportReportQueryDto,
  ): Promise<AccountingReportOptions> {
    const { data } = await this.reports.incomeStatement(clinicId, {
      start: query.start,
      end: query.end,
      costCenterId: query.costCenterId,
    });

    return {
      title: 'Estado de Resultados',
      subtitle: `${dateText(data.start)} al ${dateText(data.end)}`,
      meta: [
        {
          label: 'Período',
          value: `${dateText(data.start)} al ${dateText(data.end)}`,
        },
      ],
      sections: data.sections.map((section) => ({
        title: section.label,
        columns: [
          { header: 'Código', width: 0.16 },
          { header: 'Cuenta', width: 0.6 },
          { header: 'Importe', width: 0.24, align: 'right' },
        ],
        rows: section.rows.map((row) => ({
          cells: [row.code, row.name, moneyText(row.amount)],
        })),
        totals: ['', `TOTAL ${section.label.toUpperCase()}`, moneyText(section.total)],
      })),
      notes: [
        `Resultado bruto: ${moneyText(data.totals.grossProfit)}`,
        `Resultado neto: ${moneyText(data.totals.netIncome)}`,
      ],
    };
  }

  private async buildBalanceSheet(
    clinicId: string,
    query: ExportReportQueryDto,
  ): Promise<AccountingReportOptions> {
    const { data } = await this.reports.balanceSheet(clinicId, {
      asOf: query.asOf ?? query.end,
    });

    const sections: AccountingReportSection[] = data.sections.map(
      (section) => ({
        title: section.label,
        columns: [
          { header: 'Código', width: 0.16 },
          { header: 'Cuenta', width: 0.6 },
          { header: 'Importe', width: 0.24, align: 'right' },
        ],
        rows: section.rows.map((row) => ({
          cells: [row.code, row.name, moneyText(row.amount)],
        })),
        totals: ['', `TOTAL ${section.label.toUpperCase()}`, moneyText(section.total)],
      }),
    );

    sections.push({
      title: 'Resultado del período',
      columns: [
        { header: 'Código', width: 0.16 },
        { header: 'Cuenta', width: 0.6 },
        { header: 'Importe', width: 0.24, align: 'right' },
      ],
      rows: [
        {
          cells: ['', 'Resultado acumulado del período', moneyText(data.currentResult)],
        },
      ],
      totals: ['', 'RESULTADO DEL PERÍODO', moneyText(data.currentResult)],
    });

    return {
      title: 'Balance General',
      subtitle: `Al ${dateText(data.asOf)}`,
      meta: [
        { label: 'Fecha de corte', value: dateText(data.asOf) },
        { label: 'Ecuación contable', value: data.balanced ? 'Cuadra' : 'No cuadra' },
        { label: 'Total activo', value: moneyText(data.totals.assets) },
        {
          label: 'Pasivo + Patrimonio + Resultado',
          value: moneyText(data.totals.liabilitiesAndEquity),
        },
      ],
      sections,
      notes: [
        data.balanced
          ? 'Activo = Pasivo + Patrimonio + Resultado del período.'
          : 'ADVERTENCIA: la ecuación contable no cuadra.',
      ],
    };
  }

  private async buildJournalBook(
    clinicId: string,
    query: ExportReportQueryDto,
  ): Promise<AccountingReportOptions> {
    const { data } = await this.reports.journalBook(clinicId, {
      start: query.start,
      end: query.end,
    });

    return {
      title: 'Libro Diario',
      subtitle: `${dateText(data.start)} al ${dateText(data.end)}`,
      meta: [
        {
          label: 'Período',
          value: `${dateText(data.start)} al ${dateText(data.end)}`,
        },
        { label: 'Asientos contabilizados', value: String(data.entries) },
        { label: 'Total debe', value: moneyText(data.totalDebit) },
        { label: 'Total haber', value: moneyText(data.totalCredit) },
      ],
      sections: [
        {
          title: 'Movimientos contabilizados',
          columns: [
            { header: 'Fecha', width: 0.1 },
            { header: 'Comprobante', width: 0.14 },
            { header: 'Tipo', width: 0.09 },
            { header: 'Descripción', width: 0.26 },
            { header: 'Cuenta', width: 0.23 },
            { header: 'Debe', width: 0.09, align: 'right' },
            { header: 'Haber', width: 0.09, align: 'right' },
          ],
          rows: data.rows.map((row) => ({
            cells: [
              dateText(row.entryDate),
              row.entryNumber,
              CATEGORY_LABELS[row.category] ?? row.category,
              row.description ?? '',
              `${row.accountCode} ${row.accountName}`,
              moneyText(row.debit),
              moneyText(row.credit),
            ],
          })),
          totals: [
            'TOTALES',
            '',
            '',
            '',
            '',
            moneyText(data.totalDebit),
            moneyText(data.totalCredit),
          ],
        },
      ],
      notes: ['Solo incluye asientos con estado Contabilizado.'],
    };
  }

  private async buildClosingSummary(
    clinicId: string,
    query: ExportReportQueryDto,
  ): Promise<AccountingReportOptions> {
    const year = this.resolveYear(query);
    const fiscalYear = await this.prisma.fiscalYear.findFirst({
      where: { clinicId, year },
      include: { periods: { orderBy: { month: 'asc' } } },
    });
    if (!fiscalYear) {
      throw new BadRequestException(
        `No existe una gestión fiscal para el año ${year}`,
      );
    }

    const start = `${year}-01-01`;
    const end = `${year}-12-31`;
    const [income, balance, closingEntry] = await Promise.all([
      this.reports.incomeStatement(clinicId, { start, end }),
      this.reports.balanceSheet(clinicId, { asOf: end }),
      this.prisma.journalEntry.findFirst({
        where: {
          clinicId,
          sourceType: JournalSourceType.PERIOD_CLOSING,
          status: JournalEntryStatus.POSTED,
          sourceId: { startsWith: `${fiscalYear.id}:` },
          NOT: { sourceId: { contains: ':reversal:' } },
        },
        include: {
          lines: {
            include: { account: { select: { code: true, name: true } } },
            orderBy: { lineNumber: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const sections: AccountingReportSection[] = [];
    for (const section of income.data.sections) {
      sections.push({
        title: `Estado de Resultados - ${section.label}`,
        columns: STATEMENT_COLUMNS,
        rows: section.rows.map((row) => ({
          cells: [row.code, row.name, moneyText(row.amount)],
        })),
        totals: ['', `TOTAL ${section.label.toUpperCase()}`, moneyText(section.total)],
      });
    }
    for (const section of balance.data.sections) {
      sections.push({
        title: `Balance General - ${section.label}`,
        columns: STATEMENT_COLUMNS,
        rows: section.rows.map((row) => ({
          cells: [row.code, row.name, moneyText(row.amount)],
        })),
        totals: ['', `TOTAL ${section.label.toUpperCase()}`, moneyText(section.total)],
      });
    }
    sections.push({
      title: 'Resultado del período',
      columns: STATEMENT_COLUMNS,
      rows: [
        {
          cells: ['', 'Resultado acumulado del período', moneyText(balance.data.currentResult)],
        },
      ],
      totals: ['', 'RESULTADO DEL PERÍODO', moneyText(balance.data.currentResult)],
    });

    if (closingEntry) {
      sections.push({
        title: `Asiento de cierre (${closingEntry.entryNumber})`,
        columns: [
          { header: 'Fecha', width: 0.12 },
          { header: 'Comprobante', width: 0.15 },
          { header: 'Cuenta', width: 0.3 },
          { header: 'Descripción', width: 0.25 },
          { header: 'Debe', width: 0.09, align: 'right' },
          { header: 'Haber', width: 0.09, align: 'right' },
        ],
        rows: closingEntry.lines.map((line) => ({
          cells: [
            dateText(closingEntry.entryDate),
            closingEntry.entryNumber,
            `${line.account.code} ${line.account.name}`,
            line.description ?? closingEntry.description,
            moneyText(line.debit),
            moneyText(line.credit),
          ],
        })),
        totals: [
          'TOTALES',
          '',
          '',
          '',
          moneyText(closingEntry.totalDebit),
          moneyText(closingEntry.totalCredit),
        ],
      });
    }

    const totalCostsAndExpenses = new Prisma.Decimal(
      income.data.totals.cost,
    ).plus(income.data.totals.expense);
    const closedAt = fiscalYear.periods
      .map((period) => period.closedAt)
      .filter((value): value is Date => Boolean(value))
      .sort((a, b) => b.getTime() - a.getTime())[0];

    return {
      title: 'Cierre de Gestión',
      subtitle: `${fiscalYear.name} - ${year}`,
      meta: [
        { label: 'Gestión', value: `${fiscalYear.name} (${year})` },
        {
          label: 'Estado',
          value: fiscalYear.isClosed ? 'Cerrada' : 'Abierta (cierre pendiente)',
        },
        {
          label: 'Fecha de cierre',
          value: closedAt ? dateText(closedAt) : fiscalYear.isClosed ? end : 'Pendiente',
        },
        { label: 'Período', value: `${start} al ${end}` },
        { label: 'Ingresos', value: moneyText(income.data.totals.revenue) },
        {
          label: 'Costos y gastos',
          value: moneyText(totalCostsAndExpenses),
        },
        { label: 'Resultado neto', value: moneyText(income.data.totals.netIncome) },
        {
          label: 'Ecuación contable',
          value: balance.data.balanced ? 'Cuadra' : 'No cuadra',
        },
      ],
      sections,
      notes: [
        closingEntry
          ? `Asiento de cierre: ${closingEntry.entryNumber} del ${dateText(closingEntry.entryDate)}.`
          : 'Aún no se ha generado el asiento de cierre de esta gestión.',
        'Este reporte corresponde al cierre contable de gestión. El cierre fiscal/tributario es responsabilidad de la Universidad.',
      ],
    };
  }

  private async buildReceivables(
    clinicId: string,
  ): Promise<AccountingReportOptions> {
    const records = await this.prisma.accountsReceivable.findMany({
      where: { clinicId },
      include: {
        patient: { select: { firstName: true, lastName: true } },
        insuranceProvider: { select: { name: true } },
        serviceOrder: { select: { orderNumber: true } },
      },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
    });
    const today = new Date(new Date().toISOString().slice(0, 10));
    let original = new Prisma.Decimal(0);
    let paid = new Prisma.Decimal(0);
    let balance = new Prisma.Decimal(0);

    const rows = records.map((record) => {
      original = original.plus(record.originalAmount);
      paid = paid.plus(record.paidAmount);
      balance = balance.plus(record.balance);
      const status =
        (record.status === 'OPEN' || record.status === 'PARTIAL') &&
        record.balance.gt(0) &&
        record.dueDate < today
          ? 'OVERDUE'
          : record.status;
      return {
        cells: [
          record.documentNumber,
          record.patient
            ? `${record.patient.firstName} ${record.patient.lastName}`
            : record.insuranceProvider?.name ?? '-',
          record.serviceOrder?.orderNumber ?? '',
          dateText(record.issueDate),
          dateText(record.dueDate),
          moneyText(record.originalAmount),
          moneyText(record.paidAmount),
          moneyText(record.balance),
          RECEIVABLE_STATUS_LABELS[status] ?? status,
          record.notes ?? '',
        ],
      };
    });

    return {
      title: 'Cuentas por Cobrar',
      subtitle: `Al ${dateText(today)}`,
      meta: [
        { label: 'Documentos', value: String(records.length) },
        { label: 'Total original', value: moneyText(original) },
        { label: 'Total cobrado', value: moneyText(paid) },
        { label: 'Saldo pendiente', value: moneyText(balance) },
      ],
      sections: [
        {
          title: 'Cuentas por cobrar',
          columns: [
            { header: 'Documento', width: 0.1 },
            { header: 'Paciente / Aseguradora', width: 0.18 },
            { header: 'Orden', width: 0.09 },
            { header: 'Emisión', width: 0.08 },
            { header: 'Vencimiento', width: 0.08 },
            { header: 'Original', width: 0.1, align: 'right' },
            { header: 'Pagado', width: 0.1, align: 'right' },
            { header: 'Saldo', width: 0.1, align: 'right' },
            { header: 'Estado', width: 0.07 },
            { header: 'Notas', width: 0.1 },
          ],
          rows,
          totals: [
            'TOTALES',
            '',
            '',
            '',
            '',
            moneyText(original),
            moneyText(paid),
            moneyText(balance),
            '',
            '',
          ],
        },
      ],
    };
  }

  private async buildPayables(
    clinicId: string,
  ): Promise<AccountingReportOptions> {
    const records = await this.prisma.accountsPayable.findMany({
      where: { clinicId },
      include: {
        supplier: { select: { name: true } },
        doctor: { select: { firstName: true, lastName: true } },
      },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
    });
    const today = new Date(new Date().toISOString().slice(0, 10));
    let original = new Prisma.Decimal(0);
    let paid = new Prisma.Decimal(0);
    let balance = new Prisma.Decimal(0);

    const rows = records.map((record) => {
      original = original.plus(record.originalAmount);
      paid = paid.plus(record.paidAmount);
      balance = balance.plus(record.balance);
      const status =
        (record.status === 'OPEN' || record.status === 'PARTIAL') &&
        record.balance.gt(0) &&
        record.dueDate < today
          ? 'OVERDUE'
          : record.status;
      return {
        cells: [
          record.documentNumber,
          record.supplier?.name ??
            (record.doctor
              ? `${record.doctor.firstName} ${record.doctor.lastName}`
              : '-'),
          dateText(record.issueDate),
          dateText(record.dueDate),
          moneyText(record.originalAmount),
          moneyText(record.paidAmount),
          moneyText(record.balance),
          RECEIVABLE_STATUS_LABELS[status] ?? status,
          record.notes ?? '',
        ],
      };
    });

    return {
      title: 'Cuentas por Pagar',
      subtitle: `Al ${dateText(today)}`,
      meta: [
        { label: 'Documentos', value: String(records.length) },
        { label: 'Total original', value: moneyText(original) },
        { label: 'Total pagado', value: moneyText(paid) },
        { label: 'Saldo pendiente', value: moneyText(balance) },
      ],
      sections: [
        {
          title: 'Cuentas por pagar',
          columns: [
            { header: 'Documento', width: 0.11 },
            { header: 'Proveedor / Médico', width: 0.22 },
            { header: 'Emisión', width: 0.09 },
            { header: 'Vencimiento', width: 0.09 },
            { header: 'Original', width: 0.11, align: 'right' },
            { header: 'Pagado', width: 0.11, align: 'right' },
            { header: 'Saldo', width: 0.11, align: 'right' },
            { header: 'Estado', width: 0.08 },
            { header: 'Notas', width: 0.08 },
          ],
          rows,
          totals: [
            'TOTALES',
            '',
            '',
            '',
            moneyText(original),
            moneyText(paid),
            moneyText(balance),
            '',
            '',
          ],
        },
      ],
    };
  }

  private async buildReceipts(
    clinicId: string,
    query: ExportReportQueryDto,
  ): Promise<AccountingReportOptions> {
    const issuedAt = dateRange(query.start, query.end);
    const records = await this.prisma.paymentReceipt.findMany({
      where: {
        clinicId,
        ...(query.status && { status: query.status as ReceiptStatus }),
        ...(issuedAt && { issuedAt }),
      },
      include: {
        patient: { select: { firstName: true, lastName: true, dni: true } },
        serviceOrder: { select: { orderNumber: true } },
        cashSession: {
          select: { cashRegister: { select: { name: true } } },
        },
        issuedBy: { select: { firstName: true, lastName: true } },
      },
      orderBy: { issuedAt: 'desc' },
    });
    let amount = new Prisma.Decimal(0);
    let received = new Prisma.Decimal(0);
    const rows = records.map((record) => {
      amount = amount.plus(record.amount);
      received = received.plus(record.receivedAmount ?? record.amount);
      const patient = record.patient
        ? `${record.patient.firstName} ${record.patient.lastName}`.trim()
        : '-';
      return {
        cells: [
          record.receiptNumber,
          dateText(record.issuedAt),
          patient,
          record.concept,
          PAYMENT_METHOD_LABELS[record.method] ?? record.method,
          moneyText(record.amount),
          moneyText(record.receivedAmount ?? record.amount),
          moneyText(record.changeAmount ?? 0),
          RECEIPT_STATUS_LABELS[record.status] ?? record.status,
          record.cashSession?.cashRegister?.name ?? '',
          `${record.issuedBy.firstName} ${record.issuedBy.lastName}`.trim(),
          record.reference ?? '',
        ],
      };
    });

    return {
      title: 'Recibos de Caja',
      subtitle:
        query.start || query.end
          ? `${query.start ? dateText(query.start) : 'Inicio'} al ${query.end ? dateText(query.end) : 'Hoy'}`
          : `Al ${dateText(new Date())}`,
      meta: [
        { label: 'Documentos', value: String(records.length) },
        { label: 'Total emitido', value: moneyText(amount) },
        { label: 'Total recibido', value: moneyText(received) },
        {
          label: 'Anulados',
          value: String(
            records.filter((record) => record.status !== ReceiptStatus.ISSUED)
              .length,
          ),
        },
      ],
      sections: [
        {
          title: 'Recibos',
          columns: [
            { header: 'Número', width: 0.12 },
            { header: 'Fecha', width: 0.08 },
            { header: 'Paciente', width: 0.16 },
            { header: 'Concepto', width: 0.16 },
            { header: 'Método', width: 0.08 },
            { header: 'Monto', width: 0.08, align: 'right' },
            { header: 'Recibido', width: 0.08, align: 'right' },
            { header: 'Cambio', width: 0.06, align: 'right' },
            { header: 'Estado', width: 0.06 },
            { header: 'Caja', width: 0.08 },
            { header: 'Emitido por', width: 0.08 },
            { header: 'Referencia', width: 0.06 },
          ],
          rows,
          totals: [
            'TOTALES',
            '',
            '',
            '',
            '',
            moneyText(amount),
            moneyText(received),
            '',
            '',
            '',
            '',
            '',
          ],
        },
      ],
    };
  }

  private async buildCashVouchers(
    clinicId: string,
    query: ExportReportQueryDto,
  ): Promise<AccountingReportOptions> {
    const issuedAt = dateRange(query.start, query.end);
    const records = await this.prisma.cashVoucher.findMany({
      where: {
        clinicId,
        ...(query.status && { status: query.status as ReceiptStatus }),
        ...(issuedAt && { issuedAt }),
      },
      include: {
        cashSession: { select: { cashRegister: { select: { name: true } } } },
        createdBy: { select: { firstName: true, lastName: true } },
      },
      orderBy: { issuedAt: 'desc' },
    });
    let amount = new Prisma.Decimal(0);
    const rows = records.map((record) => {
      amount = amount.plus(record.amount);
      return {
        cells: [
          record.voucherNumber,
          dateText(record.issuedAt),
          CASH_VOUCHER_TYPE_LABELS[record.type] ?? record.type,
          record.beneficiary,
          record.concept,
          record.reference ?? '',
          moneyText(record.amount),
          RECEIPT_STATUS_LABELS[record.status] ?? record.status,
          record.cashSession?.cashRegister?.name ?? '',
          `${record.createdBy.firstName} ${record.createdBy.lastName}`.trim(),
        ],
      };
    });

    return {
      title: 'Vales de Caja',
      subtitle:
        query.start || query.end
          ? `${query.start ? dateText(query.start) : 'Inicio'} al ${query.end ? dateText(query.end) : 'Hoy'}`
          : `Al ${dateText(new Date())}`,
      meta: [
        { label: 'Documentos', value: String(records.length) },
        { label: 'Total', value: moneyText(amount) },
      ],
      sections: [
        {
          title: 'Vales',
          columns: [
            { header: 'Número', width: 0.13 },
            { header: 'Fecha', width: 0.09 },
            { header: 'Tipo', width: 0.09 },
            { header: 'Beneficiario', width: 0.17 },
            { header: 'Concepto', width: 0.18 },
            { header: 'Referencia', width: 0.08 },
            { header: 'Monto', width: 0.09, align: 'right' },
            { header: 'Estado', width: 0.07 },
            { header: 'Caja', width: 0.1 },
          ],
          rows,
          totals: [
            'TOTALES',
            '',
            '',
            '',
            '',
            '',
            moneyText(amount),
            '',
            '',
            '',
          ],
        },
      ],
    };
  }

  private async buildAging(
    clinicId: string,
    kind: 'receivable' | 'payable',
    query: ExportReportQueryDto,
  ): Promise<AccountingReportOptions> {
    const reference = query.asOf ?? query.end ?? new Date();
    const asOf = new Date(reference);
    const asOfDate = new Date(
      Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()),
    );
    const where = {
      clinicId,
      balance: { gt: 0 },
      status: { notIn: ['PAID', 'CANCELLED'] as never[] },
    };
    const records =
      kind === 'receivable'
        ? await this.prisma.accountsReceivable.findMany({
            where: where as Prisma.AccountsReceivableWhereInput,
            include: {
              patient: { select: { firstName: true, lastName: true } },
              insuranceProvider: { select: { name: true } },
            },
            orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
          })
        : await this.prisma.accountsPayable.findMany({
            where: where as Prisma.AccountsPayableWhereInput,
            include: {
              supplier: { select: { name: true } },
              doctor: { select: { firstName: true, lastName: true } },
            },
            orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
          });

    const buckets = {
      current: new Prisma.Decimal(0),
      b1: new Prisma.Decimal(0),
      b2: new Prisma.Decimal(0),
      b3: new Prisma.Decimal(0),
      b4: new Prisma.Decimal(0),
    };
    let total = new Prisma.Decimal(0);

    const rows = records.map((record) => {
      const party =
        kind === 'receivable'
          ? (() => {
              const r = record as (typeof records)[number] &
                Prisma.AccountsReceivableGetPayload<{
                  include: {
                    patient: { select: { firstName: true; lastName: true } };
                    insuranceProvider: { select: { name: true } };
                  };
                }>;
              return r.patient
                ? `${r.patient.firstName} ${r.patient.lastName}`.trim()
                : r.insuranceProvider?.name ?? '-';
            })()
          : (() => {
              const r = record as Prisma.AccountsPayableGetPayload<{
                include: {
                  supplier: { select: { name: true } };
                  doctor: { select: { firstName: true; lastName: true } };
                };
              }>;
              return (
                r.supplier?.name ??
                (r.doctor
                  ? `${r.doctor.firstName} ${r.doctor.lastName}`.trim()
                  : '-')
              );
            })();
      const days = Math.floor(
        (asOfDate.getTime() - new Date(record.dueDate).getTime()) / 86_400_000,
      );
      const bucketValue = record.balance;
      total = total.plus(bucketValue);
      let current = '0';
      let b1 = '0';
      let b2 = '0';
      let b3 = '0';
      let b4 = '0';
      if (days <= 0) {
        buckets.current = buckets.current.plus(bucketValue);
        current = moneyText(bucketValue);
      } else if (days <= 30) {
        buckets.b1 = buckets.b1.plus(bucketValue);
        b1 = moneyText(bucketValue);
      } else if (days <= 60) {
        buckets.b2 = buckets.b2.plus(bucketValue);
        b2 = moneyText(bucketValue);
      } else if (days <= 90) {
        buckets.b3 = buckets.b3.plus(bucketValue);
        b3 = moneyText(bucketValue);
      } else {
        buckets.b4 = buckets.b4.plus(bucketValue);
        b4 = moneyText(bucketValue);
      }
      return {
        cells: [
          record.documentNumber,
          party,
          dateText(record.issueDate),
          dateText(record.dueDate),
          String(Math.max(days, 0)),
          moneyText(record.balance),
          current,
          b1,
          b2,
          b3,
          b4,
        ],
      };
    });

    return {
      title: kind === 'receivable' ? 'Antigüedad de CxC' : 'Antigüedad de CxP',
      subtitle: `Al ${dateText(asOfDate)}`,
      meta: [
        { label: 'Documentos', value: String(records.length) },
        { label: 'Saldo total', value: moneyText(total) },
        { label: 'Por vencer', value: moneyText(buckets.current) },
        { label: 'Vencido 1-30', value: moneyText(buckets.b1) },
        { label: 'Vencido 31-60', value: moneyText(buckets.b2) },
        { label: 'Vencido 61-90', value: moneyText(buckets.b3) },
        { label: 'Vencido > 90', value: moneyText(buckets.b4) },
      ],
      sections: [
        {
          title: 'Antigüedad de saldos',
          columns: [
            { header: 'Documento', width: 0.11 },
            {
              header: kind === 'receivable' ? 'Paciente / Aseguradora' : 'Proveedor / Médico',
              width: 0.17,
            },
            { header: 'Emisión', width: 0.08 },
            { header: 'Vencimiento', width: 0.08 },
            { header: 'Días', width: 0.05 },
            { header: 'Saldo', width: 0.1, align: 'right' },
            { header: 'Por vencer', width: 0.1, align: 'right' },
            { header: '1-30', width: 0.1, align: 'right' },
            { header: '31-60', width: 0.1, align: 'right' },
            { header: '61-90', width: 0.1, align: 'right' },
            { header: '> 90', width: 0.1, align: 'right' },
          ],
          rows,
          totals: [
            'TOTALES',
            '',
            '',
            '',
            '',
            moneyText(total),
            moneyText(buckets.current),
            moneyText(buckets.b1),
            moneyText(buckets.b2),
            moneyText(buckets.b3),
            moneyText(buckets.b4),
          ],
        },
      ],
    };
  }

  private async toXlsx(report: AccountingReportOptions): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Poli-ERP';
    workbook.created = new Date();
    const columnCount = Math.max(
      6,
      ...report.sections.map((section) => section.columns.length),
    );
    const widths = [22, 34, 18, 24, 20, 16, 16, 16, 12, 18];
    const sheet = workbook.addWorksheet('Reporte', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    sheet.columns = Array.from({ length: columnCount }, (_, index) => ({
      width: widths[index] ?? 16,
    }));

    const titleRow = sheet.addRow([report.title]);
    titleRow.font = { bold: true, size: 16 };
    sheet.mergeCells(titleRow.number, 1, titleRow.number, columnCount);
    if (report.subtitle) {
      const subtitleRow = sheet.addRow([report.subtitle]);
      subtitleRow.font = { bold: true, size: 11, color: { argb: 'FF0E7490' } };
      sheet.mergeCells(subtitleRow.number, 1, subtitleRow.number, columnCount);
    }
    sheet.addRow([]);

    for (const meta of report.meta ?? []) {
      const row = sheet.addRow([meta.label, meta.value]);
      row.getCell(1).font = { bold: true };
    }
    sheet.addRow([]);

    for (const section of report.sections) {
      const sectionRow = sheet.addRow([section.title.toUpperCase()]);
      sectionRow.font = { bold: true, size: 12, color: { argb: 'FF0E7490' } };
      sheet.mergeCells(sectionRow.number, 1, sectionRow.number, columnCount);

      const headerRow = sheet.addRow(
        section.columns.map((column) => column.header),
      );
      headerRow.font = { bold: true };
      headerRow.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE2E8F0' },
        };
        cell.border = {
          bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
        };
      });

      for (const row of section.rows) {
        const sheetRow = sheet.addRow(row.cells);
        if (row.bold) sheetRow.font = { bold: true };
      }

      if (section.totals) {
        const totalsRow = sheet.addRow(section.totals);
        totalsRow.font = { bold: true };
        totalsRow.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin', color: { argb: 'FF94A3B8' } },
          };
        });
      }
      sheet.addRow([]);
    }

    if (report.notes?.length) {
      const notesRow = sheet.addRow(['NOTAS']);
      notesRow.font = { bold: true };
      for (const note of report.notes) sheet.addRow([note]);
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }
}
