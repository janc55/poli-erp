import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Prisma } from '@poli-erp/database';
import { map, type Observable } from 'rxjs';

/**
 * Convierte Prisma.Decimal a string en las respuestas JSON. Debe ejecutarse
 * antes de ClassSerializerInterceptor para evitar que Decimal.js se convierta
 * en un objeto { s, e, d }.
 */
@Injectable()
export class DecimalSerializerInterceptor implements NestInterceptor {
  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return next.handle().pipe(map((value) => this.toPlain(value)));
  }

  private toPlain(value: unknown): unknown {
    if (Prisma.Decimal.isDecimal(value)) {
      return value.toString();
    }
    if (value instanceof Date) {
      return value;
    }
    if (Array.isArray(value)) {
      return value.map((item) => this.toPlain(item));
    }
    if (value && typeof value === 'object') {
      const output: Record<string, unknown> = {};
      for (const [key, child] of Object.entries(value)) {
        output[key] = this.toPlain(child);
      }
      return output;
    }
    return value;
  }
}
