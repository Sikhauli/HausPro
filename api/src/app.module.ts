import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import * as Joi from 'joi';
import { PrismaModule } from './prisma/prisma.module';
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

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'test', 'production')
          .default('development'),

        PORT: Joi.number().default(3000),
        // Set this to the exact trusted proxy hop count for the deployment.
        // Directly exposed deployments should keep the default of 0.
        TRUST_PROXY_HOPS: Joi.number().integer().min(0).max(5).default(0),
        SWAGGER_ENABLED: Joi.boolean().when('NODE_ENV', { is: 'production', then: Joi.valid(false).default(false), otherwise: Joi.boolean().default(true)}),

        DATABASE_URL: Joi.string().required(),

        JWT_SECRET: Joi.string().min(32).required(),
        JWT_EXPIRES_IN: Joi.string().default('15m'),

        // Refresh token lifetime — used by TokenService.refreshTtlMs
        REFRESH_TOKEN_DAYS: Joi.number().integer().min(1).max(365).default(30),

        CORS_ORIGINS: Joi.string().when('NODE_ENV', {
          is: 'production', then: Joi.required(),
          otherwise: Joi.string().default('http://localhost:8081,http://localhost:19006'),
        }),

        PAYMENT_PROVIDER: Joi.string().valid('stitch', 'paystack').default('stitch'),
        PAYSTACK_SECRET_KEY: Joi.string().empty('').pattern(/^sk_test_/).when('PAYMENT_PROVIDER', { is: 'paystack', then: Joi.required(), otherwise: Joi.optional() }),
        PAYSTACK_CALLBACK_URL: Joi.string().empty('').uri().optional(),
        PROVIDER_PAYOUTS_MODE: Joi.string().valid('manual', 'automatic').default('manual'),

        STITCH_MODE: Joi.string().valid('mock', 'real').when('PAYMENT_PROVIDER', { is: 'stitch', then: Joi.string().valid('mock', 'real').when('NODE_ENV', { is: 'production', then: Joi.valid('real').required(), otherwise: Joi.string().valid('mock', 'real').default('mock') }), otherwise: Joi.string().valid('mock', 'real').default('mock') }),
        STITCH_CLIENT_ID: Joi.string().empty('').when('PAYMENT_PROVIDER', { is: 'stitch', then: Joi.string().empty('').when('STITCH_MODE', { is: 'real', then: Joi.required(), otherwise: Joi.optional() }), otherwise: Joi.optional() }),
        STITCH_CLIENT_SECRET: Joi.string().empty('').when('PAYMENT_PROVIDER', { is: 'stitch', then: Joi.string().empty('').when('STITCH_MODE', { is: 'real', then: Joi.required(), otherwise: Joi.optional() }), otherwise: Joi.optional() }),
        STITCH_MERCHANT_ID: Joi.string().empty('').optional(),
        STITCH_REDIRECT_URI: Joi.string().empty('').uri().when('PAYMENT_PROVIDER', { is: 'stitch', then: Joi.string().empty('').uri().when('STITCH_MODE', { is: 'real', then: Joi.required(), otherwise: Joi.optional() }), otherwise: Joi.optional() }),
        STITCH_PAYOUTS_ENABLED: Joi.string().valid('true', 'false').default('false'),
        STITCH_WEBHOOK_SECRET: Joi.string().empty('').when('PAYMENT_PROVIDER', { is: 'stitch', then: Joi.string().empty('').when('STITCH_MODE', { is: 'real', then: Joi.required(), otherwise: Joi.optional() }), otherwise: Joi.optional() }),
        STITCH_BANK_ID_MAP_JSON: Joi.string().empty('').when('STITCH_PAYOUTS_ENABLED', { is: 'true', then: Joi.required(), otherwise: Joi.optional() }),
        // Product owner must choose the fee rate explicitly before real payouts are enabled.
        PLATFORM_FEE_BPS: Joi.number().integer().min(0).max(3000).when('STITCH_PAYOUTS_ENABLED', { is: 'true', then: Joi.required(), otherwise: Joi.optional() }),
        ADMIN_DUAL_APPROVAL_THRESHOLD_CENTS: Joi.number().integer().min(10000).when('STITCH_PAYOUTS_ENABLED', { is: 'true', then: Joi.required(), otherwise: Joi.optional() }),
        ESCROW_AUTO_RELEASE_HOURS: Joi.number().integer().min(24).max(720).default(72),
        ESCROW_PROOF_REVIEW_HOURS: Joi.number().integer().min(24).max(168).default(48),
        UNPAID_ACCEPTED_JOB_EXPIRY_HOURS: Joi.number().integer().min(1).max(168).default(24),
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

        // Paystack uses PAYSTACK_SECRET_KEY for HMAC-SHA512 webhook verification.
        // Canonical internal event signature; external Stitch events are verified with Svix first.
        PAYMENT_WEBHOOK_SECRET: Joi.string().min(32).when('PAYMENT_PROVIDER', { is: 'paystack', then: Joi.required(), otherwise: Joi.string().min(32).when('STITCH_MODE', { is: 'real', then: Joi.required(), otherwise: Joi.optional() }) }),

        UPLOAD_DIR: Joi.string().default('./storage'),
        UPLOAD_SIGNING_SECRET: Joi.string().min(32).when('NODE_ENV', { is: 'production', then: Joi.required(), otherwise: Joi.optional() }),
        BANK_ENCRYPTION_KEY: Joi.string().min(32).required(),
        REQUEST_BODY_LIMIT: Joi.string().default('1mb'),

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
    AuthModule,
    UsersModule,
    VerificationModule,
    JobsModule,
    UploadsModule,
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
  ],
  controllers: [HealthController, EnterpriseHealthController],
  providers: [IdempotencyService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationMiddleware, RequestLoggerMiddleware).forRoutes('{*path}');
  }
}