import type { Response } from 'express';

/**
 * Envía el PDF directamente con `res.send` para evitar que el
 * ClassSerializerInterceptor intente serializar un StreamableFile.
 */
export function sendPdf(
  res: Response,
  buffer: Buffer,
  filename: string,
): void {
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Content-Length': String(buffer.length),
    'Cache-Control': 'no-store',
  });
  res.send(buffer);
}
