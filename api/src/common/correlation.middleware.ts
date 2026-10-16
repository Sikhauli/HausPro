import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Request, Response, NextFunction } from 'express';

const SAFE_CORRELATION_ID = /^[A-Za-z0-9._:-]{1,100}$/;

@Injectable()
export class CorrelationMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const incoming = req.headers['x-correlation-id'];
    const candidate = typeof incoming === 'string' ? incoming.trim() : '';
    // Never echo arbitrary user input into response headers or structured logs.
    const id = SAFE_CORRELATION_ID.test(candidate) ? candidate : `haus-${randomUUID()}`;
    (req as any).correlationId = id;
    res.setHeader('x-correlation-id', id);
    next();
  }
}
