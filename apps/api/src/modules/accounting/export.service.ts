import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  AccountingReportOptions,
  AccountingReportSection,
  PdfService,
  formatPdfMoney,
} from '../../shared/pdf/pdf.service';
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

@Injectable()
export class AccountingExportService {
  constructor(
    private reports: AccountingReportsService,
    private pdf: PdfService,
  ) {}

  async export(clinicId: string, query: ExportReportQueryDto): Promise<ExportResult> {
    const report = await this.build(clinicId, query);
    const filename = `${fileSlug(report.title)}-${dateText(
      query.asOf ?? query.end ?? new Date(),
    )}.${query.format}`;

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
      default:
        throw new BadRequestException('Tipo de reporte no soportado');
    }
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

  private async toXlsx(report: AccountingReportOptions): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Poli-ERP';
    workbook.created = new Date();
    const sheet = workbook.addWorksheet('Reporte', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    sheet.columns = [
      { width: 18 },
      { width: 44 },
      { width: 18 },
      { width: 18 },
      { width: 18 },
      { width: 18 },
    ];

    const titleRow = sheet.addRow([report.title]);
    titleRow.font = { bold: true, size: 16 };
    sheet.mergeCells(`A${titleRow.number}:F${titleRow.number}`);
    if (report.subtitle) {
      const subtitleRow = sheet.addRow([report.subtitle]);
      subtitleRow.font = { bold: true, size: 11, color: { argb: 'FF0E7490' } };
      sheet.mergeCells(`A${subtitleRow.number}:F${subtitleRow.number}`);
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
      sheet.mergeCells(`A${sectionRow.number}:F${sectionRow.number}`);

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
