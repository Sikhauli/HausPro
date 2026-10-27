import {
    ArgumentsHost,
    Catch,
    ExceptionFilter,
    HttpException,
    HttpStatus,
    Logger,
  } from '@nestjs/common';
  import type { Request, Response } from 'express';
  import { SentryErrorReporter } from '../observability/sentry-error-reporter.service';
  
  @Catch()
  export class AllExceptionsFilter implements ExceptionFilter {
    private readonly log = new Logger('HttpException');

    constructor(private readonly reporter?: SentryErrorReporter) {}
  
    catch(exception: unknown, host: ArgumentsHost) {
      const ctx = host.switchToHttp();
      const res = ctx.getResponse<Response>();
      const req = ctx.getRequest<Request>();
      const correlationId = (req as any).correlationId ?? 'unknown';
  
      let status = HttpStatus.INTERNAL_SERVER_ERROR;
      let message: string | string[] = 'Internal server error';
      let code = 'INTERNAL_ERROR';
  
      if (exception instanceof HttpException) {
        status = exception.getStatus();
        const body = exception.getResponse();
        if (typeof body === 'string') {
          message = body;
        } else if (typeof body === 'object' && body !== null) {
          message = (body as any).message ?? exception.message;
          code = (body as any).error ?? code;
        }
      } else if (this.isPrismaError(exception)) {
        const prismaCode = (exception as { code: string }).code;
        const error = exception as Error;
        this.log.error(`prisma.error code=${prismaCode} correlationId=${correlationId}: ${error.message}`, error.stack);
        // Map expected persistence conflicts to stable HTTP semantics without leaking SQL details.
        if (prismaCode === 'P2002' || prismaCode === 'P2003' || prismaCode === 'P2034') {
          status = HttpStatus.CONFLICT;
          message = prismaCode === 'P2002' ? 'A record with these details already exists.' : prismaCode === 'P2034' ? 'The record changed concurrently. Refresh and retry.' : 'The operation conflicts with related records.';
          code = 'DATABASE_CONFLICT';
        } else if (prismaCode === 'P2025') {
          status = HttpStatus.NOT_FOUND;
          message = 'The requested record was not found.';
          code = 'NOT_FOUND';
        } else {
          message = 'A database error occurred.';
          code = 'DATABASE_ERROR';
        }
      } else {
        const error = exception instanceof Error ? exception : new Error(String(exception));
        this.log.error(`unhandled correlationId=${correlationId}: ${error.message}`, error.stack);
      }
  
      if (status >= 500) {
        const error = exception instanceof Error ? exception : new Error(String(exception));
        void this.reporter?.captureException(error, {
          correlationId: String(correlationId),
          method: req.method,
          path: req.path,
          statusCode: status,
        });
      }

      res.status(status).json({
        statusCode: status,
        code,
        message,
        correlationId,
        timestamp: new Date().toISOString(),
      });
    }
  
    private isPrismaError(e: unknown): boolean {
      return typeof e === 'object' && e !== null && 'code' in e &&
        typeof (e as { code?: unknown }).code === 'string' &&
        (e as { code: string }).code.startsWith('P');
    }
  }