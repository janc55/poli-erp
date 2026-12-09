import { Injectable } from '@nestjs/common';
import type { DocumentSequenceType, Prisma } from '@poli-erp/database';

@Injectable()
export class DocumentSequenceService {
  /**
   * Genera el siguiente correlativo dentro de una transacción.
   * El advisory lock serializa por clínica + tipo + año.
   */
  async nextNumber(
    tx: Prisma.TransactionClient,
    clinicId: string,
    type: DocumentSequenceType,
    prefix: string,
  ): Promise<string> {
    const year = new Date().getFullYear();
    const lockKey = `sequence:${clinicId}:${type}:${year}`;

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}), 0)`;

    const sequence = await tx.documentSequence.upsert({
      where: {
        clinicId_type_year: { clinicId, type, year },
      },
      create: {
        clinicId,
        type,
        year,
        prefix,
        lastNumber: 1,
      },
      update: {
        prefix,
        lastNumber: { increment: 1 },
      },
    });

    return `${prefix}-${year}-${String(sequence.lastNumber).padStart(6, '0')}`;
  }
}
