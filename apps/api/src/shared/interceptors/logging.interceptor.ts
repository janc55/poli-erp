import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import { finalize, type Observable } from 'rxjs';
import type { Request, Response } from 'express';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<
      Request & { user?: { id?: string; role?: string } }
    >();
    const res = context.switchToHttp().getResponse<Response>();
    const { method, url } = req;
    const start = Date.now();
    const requestId =
      typeof req.headers['x-request-id'] === 'string'
        ? req.headers['x-request-id']
        : '-';

    return next.handle().pipe(
      finalize(() => {
        const ms = Date.now() - start;
        const user = req.user?.id ? ` user=${req.user.id}` : '';
        this.logger.log(
          `${method} ${url} ${res.statusCode} ${ms}ms req=${requestId}${user}`,
        );
      }),
    );
  }
}
