import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { StringValue } from 'ms';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthRepository } from './auth.repository';
import { TokenService } from './tokens/token.service';
import { JwtGuard } from '../common/auth';
import { PrismaModule } from '../prisma/prisma.module';
import { RefreshTokenRepository } from './tokens/refresh-token.repository';
import { RefreshTokenCleanup } from './tokens/refresh-token.cleanup';
import { DeliveryModule } from '../delivery/delivery.module';

@Module({
  imports: [
    PrismaModule,
    ConfigModule,
    DeliveryModule,
    JwtModule.registerAsync({
      global: true, 
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: config.get<string>('JWT_EXPIRES_IN', '15m') as StringValue,
          issuer: 'haus-pro',
          audience: 'haus-mobile',
        },
      }),
    }),
  ],
  providers: [
    AuthService,
    AuthRepository,
    RefreshTokenRepository,
    RefreshTokenCleanup,
    TokenService,
    JwtGuard,
  ],
  controllers: [AuthController],
  exports: [
    AuthService,
    AuthRepository,
    RefreshTokenRepository,
    RefreshTokenCleanup,
    TokenService,
    JwtModule,
    JwtGuard,
  ],
})
export class AuthModule {}