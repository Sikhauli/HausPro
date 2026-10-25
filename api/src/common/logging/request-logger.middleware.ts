import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');
  private hasSeenRequest = false;

  use(req: Request, res: Response, next: NextFunction) {
    const started = Date.now();
    const firstRequestAfterBoot = !this.hasSeenRequest;
    this.hasSeenRequest = true;

    res.on('finish', () => {
      // Never log originalUrl: query strings can contain OTPs, signed URLs,
      // reset tokens or other credentials. Prefer Express's matched route
      // template to avoid a separate metric series for every resource ID.
      const matchedPath = req.route?.path
        ? `${req.baseUrl || ''}${String(req.route.path)}`
        : (req.path || '/');
      const route = matchedPath.slice(0, 300);
      const correlationId = (req as any).correlationId || 'unknown';
      const durationMs = Date.now() - started;
      const uptimeMs = Math.round(process.uptime() * 1000);

      this.logger.log(JSON.stringify({
        metric: 'http_request',
        method: req.method,
        route,
        status: res.statusCode,
        durationMs,
        processUptimeMs: uptimeMs,
        firstRequestAfterBoot,
        likelyColdStartWindow: firstRequestAfterBoot && uptimeMs < 60_000,
        correlationId,
      }));
    });
    next();
  }
}
