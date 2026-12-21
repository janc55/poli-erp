import { BadRequestException } from '@nestjs/common';
import type { Response } from 'express';
import ExcelJS from 'exceljs';

export interface ExcelImportRow {
  rowNumber: number;
  values: Record<string, string>;
}

export interface ExcelImportSheet {
  sheetName: string;
  headers: string[];
  rows: ExcelImportRow[];
}

export interface ExcelTemplateColumn {
  header: string;
  width?: number;
}

export interface ExcelTemplateOptions {
  sheetName: string;
  columns: ExcelTemplateColumn[];
  sampleRows: string[][];
  instructions?: string[];
}

export function normalizeKey(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function cellValue(row: ExcelImportRow, ...aliases: string[]) {
  for (const alias of aliases) {
    const value = row.values[normalizeKey(alias)];
    if (value) return value;
  }
  return '';
}

export function hasColumn(
  sheet: ExcelImportSheet,
  ...aliases: string[]
): boolean {
  const keys = new Set(sheet.headers.map(normalizeKey));
  return aliases.some((alias) => keys.has(normalizeKey(alias)));
}

export function parseBoolean(value: string): boolean | undefined {
  const text = normalizeKey(value);
  if (!text) return undefined;
  if (['si', 's', '1', 'true', 'verdadero', 'x', 'yes', 'y'].includes(text)) {
    return true;
  }
  if (['no', 'n', '0', 'false', 'falso'].includes(text)) {
    return false;
  }
  throw new Error(`Valor Sí/No no válido: "${value}"`);
}

export function parseNumber(value: string): number | null {
  const raw = value.trim();
  if (!raw) return null;
  const cleaned = raw.replace(/[^\d,.-]/g, '');
  if (!cleaned) return null;
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized =
      cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    normalized =
      parts.length === 2 && parts[1].length <= 2
        ? `${parts[0]}.${parts[1]}`
        : cleaned.replace(/,/g, '');
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseNonNegativeInteger(
  value: string,
  fieldLabel: string,
): number | null {
  if (!value.trim()) return null;
  const parsed = parseNumber(value);
  if (parsed === null || !Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${fieldLabel} debe ser un número entero mayor o igual a 0`);
  }
  return parsed;
}

export async function readExcelSheet(buffer: Buffer): Promise<ExcelImportSheet> {
  if (!buffer || buffer.length === 0) {
    throw new BadRequestException('El archivo Excel está vacío');
  }
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new BadRequestException(
      'No se pudo leer el archivo. Usa un Excel válido en formato .xlsx',
    );
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new BadRequestException('El archivo Excel no contiene hojas de cálculo');
  }

  const rawRows: Array<{ rowNumber: number; cells: string[] }> = [];
  const columnCount = Math.max(sheet.columnCount, 1);
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const cells: string[] = [];
    let hasValue = false;
    for (let column = 1; column <= columnCount; column += 1) {
      const text = String(row.getCell(column).text ?? '').trim();
      cells.push(text);
      if (text) hasValue = true;
    }
    if (hasValue) rawRows.push({ rowNumber, cells });
  });

  if (rawRows.length === 0) {
    throw new BadRequestException('El archivo Excel no tiene datos para importar');
  }

  const headerRow = rawRows[0];
  const headers = headerRow.cells;
  const keyByColumn = headers.map((header) => normalizeKey(header));
  const rows = rawRows.slice(1).map((raw) => {
    const values: Record<string, string> = {};
    for (let index = 0; index < keyByColumn.length; index += 1) {
      const key = keyByColumn[index];
      if (!key) continue;
      const value = raw.cells[index] ?? '';
      if (value) values[key] = value;
    }
    return { rowNumber: raw.rowNumber, values };
  });

  return {
    sheetName: sheet.name,
    headers: headers.filter(Boolean),
    rows,
  };
}

export async function buildExcelTemplate(
  options: ExcelTemplateOptions,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Poli-ERP';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(options.sheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  sheet.columns = options.columns.map((column) => ({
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
  headerRow.height = 28;

  for (const row of options.sampleRows) {
    const added = sheet.addRow(row);
    added.font = { italic: true, color: { argb: 'FF64748B' } };
  }

  if (options.instructions?.length) {
    const guide = workbook.addWorksheet('Instrucciones');
    guide.columns = [{ width: 110 }];
    const title = guide.addRow(['Instrucciones de importación']);
    title.font = { bold: true, size: 14, color: { argb: 'FF911A1C' } };
    guide.addRow([]);
    for (const line of options.instructions) {
      const added = guide.addRow([line]);
      added.alignment = { wrapText: true, vertical: 'top' };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function sendExcelFile(
  res: Response,
  buffer: Buffer,
  filename: string,
) {
  res.set({
    'Content-Type':
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': String(buffer.length),
    'Cache-Control': 'no-store',
  });
  res.send(buffer);
}
