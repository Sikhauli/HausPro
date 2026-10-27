import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { resolve } from 'path';
import { createHmac, timingSafeEqual } from 'crypto';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { UploadsService } from './uploads/uploads.service';
import { SentryErrorReporter } from './common/observability/sentry-error-reporter.service';

async function bootstrap(): Promise<void> {

  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    {
      bodyParser: false,
      rawBody: true,
      abortOnError: false,
    },
  );
  app.enableShutdownHooks();
  app.useBodyParser('json', { limit: process.env.REQUEST_BODY_LIMIT || '1mb', verify: (req, _res, buf) => { (req as any).rawBody = Buffer.from(buf); } });
  app.useBodyParser('urlencoded', { extended: true, limit: process.env.REQUEST_BODY_LIMIT || '1mb' });

  const config = app.get(ConfigService);
  const isProduction = config.get<string>('NODE_ENV') === 'production';

  app.setGlobalPrefix('api');
  const trustProxyHops = config.get<number>('TRUST_PROXY_HOPS', 0);
  app.getHttpAdapter().getInstance().set('trust proxy', trustProxyHops);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }),
  );

  const configuredOrigins = config
    .get<string>('CORS_ORIGINS', '')
    .split(',')
    .map((x: string) => x.trim())
    .filter(Boolean);

  if (isProduction && !config.get<string>('CORS_ORIGINS')?.trim()) {
    throw new Error('CORS_ORIGINS must be explicitly configured in production');
  }
  if (isProduction && configuredOrigins.includes('*')) {
    throw new Error('CORS_ORIGINS=* is forbidden in production');
  }

  app.enableCors({
    origin: configuredOrigins.length ? configuredOrigins : false,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-Id', 'Idempotency-Key', 'X-Request-Id', 'X-Admin-MFA-Token'],
    exposedHeaders: ['X-Correlation-Id'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: true },
      stopAtFirstError: false,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter(app.get(SentryErrorReporter)));
  // Private local uploads are served only after short-lived signature validation.
  // In S3 mode the service returns an object-store presigned URL instead.
  const uploadsService = app.get(UploadsService, { strict: false });
  app.getHttpAdapter().getInstance().get('/uploads/:filename', (req, res) => {
    if (config.get<string>('S3_BUCKET')) return res.status(404).json({ statusCode: 404, message: 'Use the signed object-storage URL' });
    const filename = String(req.params.filename || '');
    const expires = Number(req.query.expires);
    const signature = String(req.query.signature || '').toLowerCase();
    if (!uploadsService.verifyLocalSignature(filename, expires, signature)) return res.status(403).json({ statusCode: 403, message: 'Invalid or expired file signature' });
    const storageDir = resolve(process.cwd(), config.get<string>('UPLOAD_DIR', './storage'));
    return res.sendFile(filename, { root: storageDir, dotfiles: 'deny' }, (error) => {
      if (error && !res.headersSent) { const statusCode = (error as any).statusCode || 404; res.status(statusCode).json({ statusCode, message: 'File not found' }); }
    });
  });

  const doc = new DocumentBuilder()
    .setTitle('Haus Pro API')
    .setDescription('Enterprise service marketplace API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  // API documentation is enabled by default in development and disabled in
  // production unless an explicit non-production deployment policy changes it.
  if (config.get<boolean>('SWAGGER_ENABLED', !isProduction) && !isProduction) {
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, doc));
  }

  const port = config.get<number>('PORT', 3000);
  await app.listen(port, '0.0.0.0');

  console.log(`Haus Pro API listening on http://0.0.0.0:${port}/api`);
}

void bootstrap();