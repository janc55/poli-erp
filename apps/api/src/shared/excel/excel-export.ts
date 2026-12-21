import ExcelJS from 'exceljs';

export interface ExcelExportColumn {
  header: string;
  width?: number;
}

export interface ExcelExportSheet {
  name: string;
  columns: ExcelExportColumn[];
  rows: Array<Array<string | number | boolean | null | undefined>>;
}

/**
 * Construye un libro .xlsx con una o varias hojas tabulares.
 * La primera fila de cada hoja se estiliza como encabezado y queda congelada.
 */
export async function buildExcelWorkbook(
  sheets: ExcelExportSheet[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Poli-ERP';
  workbook.created = new Date();

  for (const sheetDefinition of sheets) {
    const sheetName = sheetDefinition.name.slice(0, 31);
    const sheet = workbook.addWorksheet(sheetName, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    sheet.columns = sheetDefinition.columns.map((column) => ({
      header: column.header,
      width: column.width ?? 18,
    }));

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF911A1C' },
    };
    headerRow.alignment = { vertical: 'middle', wrapText: true };
    headerRow.height = 24;

    for (const row of sheetDefinition.rows) {
      sheet.addRow(row);
    }

    if (sheetDefinition.columns.length > 0) {
      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: sheetDefinition.columns.length },
      };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function excelDate(value: Date | string | null | undefined): string {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export function excelDateTime(value: Date | string | null | undefined): string {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().replace('T', ' ').slice(0, 16);
}
