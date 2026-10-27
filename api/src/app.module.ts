import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import * as Joi from 'joi';
import { PrismaModule } from './prisma/prisma.module';
import { RedisCacheModule } from './common/cache/redis-cache.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { VerificationModule } from './verification/verification.module';
import { JobsModule } from './jobs/jobs.module';
import { PaymentsModule } from './payments/payments.module';
import { EscrowModule } from './escrow/escrow.module';
import { DisputesModule } from './disputes/disputes.module';
import { BankModule } from './bank/bank.module';
import { ActivityModule } from './activity/activity.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ChatModule } from './chat/chat.module';
import { AuditModule } from './common/audit/audit.module';
import { SecurityModule } from './common/security/security.module';
import { EnterpriseHealthController } from './common/health/health.controller';
import { RequestLoggerMiddleware } from './common/logging/request-logger.middleware';
import { AdminModule } from './admin/admin.module';
import { CorrelationMiddleware } from './common/correlation.middleware';
import { IdempotencyService } from './common/idempotency.service';
import { HealthController } from './common/health.controller';
import { SupportModule } from './support/support.module';
import { PreferencesModule } from './preferences/preferences.module';
import { DeliveryModule } from './delivery/delivery.module';
import { UploadsModule } from './uploads/uploads.module';
import { PortfolioModule } from './portfolio/portfolio.module';
import { SentryErrorReporter } from './common/observability/sentry-error-reporter.service';
import { DistributedRateLimitMiddleware } from './common/distributed-rate-limit.middleware';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'test', 'production')
          .default('development'),

        // Dev convenience only: returns OTPs in API responses when delivery is
        // suppressed. Never set in production; ignored there regardless.
        DEV_EXPOSE_OTP: Joi.string()
          .valid('true', 'false')
          .when('NODE_ENV', { is: 'production', then: Joi.valid('false').default('false'), otherwise: Joi.valid('true', 'false').default('false') }),

        PORT: Joi.number().default(3000),
        // Set this to the exact trusted proxy hop count for the deployment.
        // Directly exposed deployments should keep the default of 0.
        TRUST_PROXY_HOPS: Joi.number().integer().min(0).max(5).default(0),
        SWAGGER_ENABLED: Joi.boolean().when('NODE_ENV', { is: 'production', then: Joi.valid(false).default(false), otherwise: Joi.boolean().default(true)}),

        DATABASE_URL: Joi.string().required(),
        // Per-process pool budget. Multiply by max API replicas before selecting the PostgreSQL tier.
        DATABASE_POOL_CONNECTION_LIMIT: Joi.number().integer().min(1).max(100).default(10),
        DATABASE_POOL_TIMEOUT_SECONDS: Joi.number().integer().min(1).max(120).default(10),
        DATABASE_CONNECT_TIMEOUT_SECONDS: Joi.number().integer().min(1).max(120).default(10),

        JWT_SECRET: Joi.string().min(32).required(),
        JWT_EXPIRES_IN: Joi.string().default('15m'),

        // Refresh token lifetime — used by TokenService.refreshTtlMs
        REFRESH_TOKEN_DAYS: Joi.number().integer().min(1).max(365).default(30),

        CORS_ORIGINS: Joi.string().when('NODE_ENV', {
          is: 'production', then: Joi.required(),
          otherwise: Joi.string().default('http://localhost:8081,http://localhost:19006'),
        }),

        PAYSTACK_MODE: Joi.string().valid('mock', 'test', 'live').when('NODE_ENV', {
          is: 'production',
          then: Joi.valid('test', 'live').required(),
          otherwise: Joi.string().valid('mock', 'test', 'live').default('mock'),
        }),
        PAYSTACK_SECRET_KEY: Joi.string().empty('').when('PAYSTACK_MODE', {
          is: 'test', then: Joi.string().pattern(/^sk_test_/).required(),
          otherwise: Joi.when('PAYSTACK_MODE', { is: 'live', then: Joi.string().pattern(/^sk_live_/).required(), otherwise: Joi.optional() }),
        }),
        PAYSTACK_CALLBACK_URL: Joi.string().empty('').uri().when('PAYSTACK_MODE', {
          is: Joi.valid('test', 'live'), then: Joi.required(), otherwise: Joi.optional(),
        }),
        PAYSTACK_LIVE_PAYMENTS_ENABLED: Joi.string().valid('true', 'false').default('false').when('PAYSTACK_MODE', {
          is: 'live', then: Joi.valid('true').required(), otherwise: Joi.optional(),
        }),
        // Sandbox payout acceptance may be enabled only in test mode. Live payouts remain hard-disabled.
        PAYSTACK_PAYOUTS_ENABLED: Joi.string().valid('true', 'false').when('PAYSTACK_MODE', {
          is: 'test', then: Joi.string().valid('true', 'false').default('false'),
          otherwise: Joi.string().valid('false').default('false'),
        }),
        PAYSTACK_LIVE_PAYOUTS_ENABLED: Joi.string().valid('false').default('false'),
        PAYSTACK_ACCOUNT_VALIDATION_ENABLED: Joi.string().valid('true', 'false').when('PAYSTACK_MODE', {
          is: 'test', then: Joi.string().valid('true', 'false').default('false'),
          otherwise: Joi.string().valid('false').default('false'),
        }),
        ESCROW_AUTO_RELEASE_HOURS: Joi.number().integer().min(24).max(720).default(72),
        ESCROW_PROOF_REVIEW_HOURS: Joi.number().integer().min(24).max(168).default(48),
        UNPAID_ACCEPTED_JOB_EXPIRY_HOURS: Joi.number().integer().min(1).max(168).default(24),
        VERIFICATION_ASSET_RETENTION_DAYS: Joi.number().integer().min(30).max(3650).default(365),
        // VerifyNow is called only from the API. Production must use a server-side secret.
        VERIFYNOW_API_KEY: Joi.string().empty('').when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),
        VERIFYNOW_MODE: Joi.string().valid('sandbox', 'production').when('NODE_ENV', { is: 'production', then: Joi.valid('production').required(), otherwise: Joi.string().valid('sandbox', 'production').default('sandbox') }),
        S3_BUCKET: Joi.string().empty('').when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),
        S3_ENDPOINT: Joi.string().empty('').uri().optional(),
        S3_FORCE_PATH_STYLE: Joi.boolean().default(false),
        AWS_REGION: Joi.string().when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),
        MALWARE_SCAN_MODE: Joi.string().valid('disabled', 'clamd').when('NODE_ENV', { is: 'production', then: Joi.valid('clamd').required(), otherwise: Joi.string().valid('disabled', 'clamd').default('disabled') }),
        CLAMD_HOST: Joi.string().default('127.0.0.1'),
        CLAMD_PORT: Joi.number().port().default(3310),
        RESEND_API_KEY: Joi.string().empty('').when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),
        EMAIL_FROM: Joi.string().empty('').when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),
        TWILIO_ACCOUNT_SID: Joi.string().empty('').when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),
        TWILIO_AUTH_TOKEN: Joi.string().empty('').when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),
        TWILIO_FROM: Joi.string().empty('').when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),

        SENTRY_DSN: Joi.string().uri({ scheme: ['https'] }).when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),
        SENTRY_RELEASE: Joi.string().max(200).optional(),
        OPERATIONS_ALERT_WEBHOOK_URL: Joi.string().uri({ scheme: ['https'] }).when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),

        // Internal signature for canonical Paystack events after raw-body signature and API verification.
        PAYMENT_WEBHOOK_SECRET: Joi.string().min(32).when('PAYSTACK_MODE', { is: Joi.valid('test', 'live'), then: Joi.required(), otherwise: Joi.optional() }),

        UPLOAD_DIR: Joi.string().default('./storage'),
        UPLOAD_SIGNING_SECRET: Joi.string().min(32).when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),
        BANK_ENCRYPTION_KEY: Joi.string().min(32).required(),
        ADMIN_MFA_ENCRYPTION_KEY: Joi.string().min(32).when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),
        ADMIN_MFA_REQUIRED: Joi.string().valid('true', 'false').when('NODE_ENV', {
          is: 'production', then: Joi.valid('true').default('true'),
          otherwise: Joi.string().valid('true', 'false').default('false'),
        }),
        REQUEST_BODY_LIMIT: Joi.string().default('1mb'),
        // Opt-in Prisma query timing. Logs duration/target only, never SQL parameters.
        DB_QUERY_METRICS: Joi.string().valid('true', 'false').default('false'),
        // Shared distributed rate limiting requires Redis in production; never silently fall back to per-process limits.
        // Configure either native Redis (prefer rediss://) or a Redis REST URL plus token.
        REDIS_URL: Joi.string().uri({ scheme: ['redis', 'rediss'] }).when('NODE_ENV', {
          is: 'production',
          then: Joi.when('REDIS_REST_URL', { is: Joi.exist(), then: Joi.optional(), otherwise: Joi.required() }),
          otherwise: Joi.optional(),
        }),
        REDIS_REST_URL: Joi.string().uri({ scheme: ['https'] }).when('NODE_ENV', {
          is: 'production',
          then: Joi.when('REDIS_URL', { is: Joi.exist(), then: Joi.optional(), otherwise: Joi.required() }),
          otherwise: Joi.optional(),
        }),
        REDIS_REST_TOKEN: Joi.string().min(1).when('REDIS_REST_URL', {
          is: Joi.exist(), then: Joi.required(), otherwise: Joi.optional(),
        }),

        // Supabase (required by mobile; optional here unless the API also uses it)
        SUPABASE_URL: Joi.string().uri().optional(),
        SUPABASE_ANON_KEY: Joi.string().optional(),
      }),
      validationOptions: {
        abortEarly: false, // report ALL missing/invalid vars at once
      },
    }),

    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]), // ← enables @Cron in RefreshTokenCleanup

    PrismaModule,
    RedisCacheModule,
    AuthModule,
    UsersModule,
    VerificationModule,
    JobsModule,
    PaymentsModule,
    EscrowModule,
    DisputesModule,
    BankModule,
    ActivityModule,
    NotificationsModule,
    ChatModule,
    AuditModule,
    SecurityModule,
    AdminModule,
    SupportModule,
    PreferencesModule,
    DeliveryModule,
    UploadsModule,
    PortfolioModule,
  ],
  controllers: [HealthController, EnterpriseHealthController],
  providers: [IdempotencyService, SentryErrorReporter, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationMiddleware, RequestLoggerMiddleware, DistributedRateLimitMiddleware).forRoutes('{*path}');
  }
}