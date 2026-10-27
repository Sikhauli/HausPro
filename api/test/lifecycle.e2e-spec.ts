import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import type { AddressInfo } from 'net';
import { randomUUID } from 'crypto';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SentryErrorReporter } from '../src/common/observability/sentry-error-reporter.service';

const lifecycle = process.env.E2E_ENABLED === 'true' ? describe : describe.skip;

lifecycle('client-to-professional marketplace lifecycle (HTTP + PostgreSQL)', () => {
  let app: INestApplication | undefined;
  let prisma: PrismaService;
  let baseUrl = '';
  let uploadDir = '';

  const request = async (path: string, options: {
    method?: string;
    token?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}) => {
    const headers = new Headers(options.headers || {});
    if (options.token) headers.set('Authorization', `Bearer ${options.token}`);
    if (options.body !== undefined) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    const text = await response.text();
    let data: any = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = text; }
    }
    return { response, data };
  };

  const successful = async (path: string, options: Parameters<typeof request>[1] = {}) => {
    const result = await request(path, options);
    if (!result.response.ok) {
      throw new Error(`${options.method || 'GET'} ${path} returned ${result.response.status}: ${JSON.stringify(result.data)}`);
    }
    return result.data;
  };

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL || '';
    if (process.env.CI !== 'true' && !/(test|e2e)/i.test(databaseUrl)) {
      throw new Error('E2E test refused: use a disposable test/e2e database URL or run inside CI.');
    }
    process.env.NODE_ENV = 'test';
    process.env.PAYSTACK_MODE = 'mock';
    uploadDir = mkdtempSync(join(tmpdir(), 'hauspro-lifecycle-e2e-'));
    process.env.UPLOAD_DIR = uploadDir;

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: true },
    }));
    app.useGlobalFilters(new AllExceptionsFilter(app.get(SentryErrorReporter)));
    prisma = app.get(PrismaService);
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  }, 120_000);

  afterAll(async () => {
    if (app) await app.close();
    if (uploadDir) rmSync(uploadDir, { recursive: true, force: true });
  }, 30_000);

  it('creates a job, accepts a quote, funds escrow, submits proof, opens a dispute, and revokes refresh tokens', async () => {
    const suffix = randomUUID().replace(/-/g, '').slice(0, 12);
    const password = 'SecurePass123';
    const clientEmail = `hauspro.client.${suffix}@example.com`;
    const proEmail = `hauspro.pro.${suffix}@example.com`;

    const clientAuth = await successful('/api/auth/register', {
      method: 'POST',
      body: { email: clientEmail, password, username: `client${suffix}`, fullName: 'E2E Client' },
    });
    const proRegistered = await successful('/api/auth/register', {
      method: 'POST',
      body: { email: proEmail, password, username: `pro${suffix}`, fullName: 'E2E Professional' },
    });
    await prisma.user.update({ where: { id: proRegistered.user.id }, data: { role: Role.PRO } });
    const proAuth = await successful('/api/auth/login', {
      method: 'POST',
      body: { identifier: proEmail, password },
    });

    const job = await successful('/api/jobs', {
      method: 'POST',
      token: clientAuth.accessToken,
      headers: { 'Idempotency-Key': `e2e-job-${suffix}` },
      body: { title: 'Repair a leaking kitchen tap', description: 'Replace the worn washer and test for leaks.', location: 'Johannesburg' },
    });
    expect(job.id).toBeTruthy();

    const quote = await successful(`/api/jobs/${job.id}/quotes`, {
      method: 'POST',
      token: proAuth.accessToken,
      headers: { 'Idempotency-Key': `e2e-quote-${suffix}` },
      body: { amountCents: 125000, currency: 'ZAR', estimatedHours: 2, message: 'Parts and labour included.' },
    });
    expect(quote.status).toBe('SUBMITTED');

    const accepted = await successful(`/api/jobs/${job.id}/accept-quote`, {
      method: 'POST',
      token: clientAuth.accessToken,
      headers: { 'Idempotency-Key': `e2e-accept-${suffix}` },
      body: { p_quote_id: quote.id, expectedAmountCents: 125000 },
    });
    expect(accepted.job.status).toBe('ACCEPTED');
    expect(accepted.quote.status).toBe('ACCEPTED');

    const checkout = await successful('/api/payments', {
      method: 'POST',
      token: clientAuth.accessToken,
      headers: { 'Idempotency-Key': `e2e-payment-${suffix}` },
      body: { jobId: job.id, quoteId: quote.id },
    });
    expect(checkout.paymentIntentId).toBeTruthy();
    expect(checkout.mode).toBe('mock');

    const funded = await successful(`/api/payments/${checkout.paymentIntentId}/mock-confirm`, {
      method: 'POST', token: clientAuth.accessToken,
    });
    expect(funded.paymentIntent.status).toBe('PAID');
    expect(funded.escrow.status).toBe('LOCKED');
    const ledger = await prisma.ledgerEntry.findMany({ where: { paymentIntentId: checkout.paymentIntentId } });
    expect(ledger).toHaveLength(2);
    expect(ledger.reduce((sum, entry) => sum + entry.amountCents, 0)).toBe(250000);

    const pngImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/WioAAAAASUVORK5CYII=', 'base64');
    const uploadPhoto = async () => {
      const form = new FormData();
      form.append('jobId', job.id);
      form.append('file', new Blob([pngImage], { type: 'image/png' }), `proof-${randomUUID()}.png`);
      const response = await fetch(`${baseUrl}/api/escrow/proof-photo`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${proAuth.accessToken}` },
        body: form,
      });
      const text = await response.text();
      const data = text ? JSON.parse(text) : null;
      if (!response.ok) throw new Error(`POST /api/escrow/proof-photo returned ${response.status}: ${JSON.stringify(data)}`);
      return data.url as string;
    };
    const photoUrls = [await uploadPhoto(), await uploadPhoto()];
    const proof = await successful('/api/escrow/proof', {
      method: 'POST',
      token: proAuth.accessToken,
      headers: { 'Idempotency-Key': `e2e-proof-${suffix}` },
      body: { jobId: job.id, photo_urls: photoUrls },
    });
    expect(proof.status).toBe('PROOF_SUBMITTED');
    expect(proof.proofs).toHaveLength(2);

    const dispute = await successful('/api/disputes', {
      method: 'POST',
      token: clientAuth.accessToken,
      headers: { 'Idempotency-Key': `e2e-dispute-${suffix}` },
      body: { job_id: job.id, reason: 'The submitted work needs a second inspection.' },
    });
    expect(dispute.status).toBe('OPEN');
    const persistedEscrow = await prisma.escrowTransaction.findUnique({ where: { jobId: job.id } });
    const persistedJob = await prisma.job.findUnique({ where: { id: job.id } });
    expect(persistedEscrow?.status).toBe('DISPUTED');
    expect(persistedJob?.status).toBe('DISPUTED');

    const logout = await request('/api/auth/logout', {
      method: 'POST',
      body: { refreshToken: clientAuth.refreshToken },
    });
    expect(logout.response.status).toBe(204);
    const refreshAfterLogout = await request('/api/auth/refresh', {
      method: 'POST',
      body: { refreshToken: clientAuth.refreshToken },
    });
    expect(refreshAfterLogout.response.status).toBe(401);
  }, 120_000);
});
