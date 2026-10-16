import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const started = Date.now();
    res.on('finish', () => {
      // Log the path only, not originalUrl: query strings can contain OTPs,
      // signed URLs, reset tokens or other credentials.
      const path = (req.path || '/').slice(0, 300);
      const correlationId = (req as any).correlationId || 'unknown';
      this.logger.log(JSON.stringify({
        method: req.method,
        path,
        status: res.statusCode,
        durationMs: Date.now() - started,
        correlationId,
      }));
    });
    next();
  }
}
