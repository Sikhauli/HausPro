import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UploadsModule } from '../uploads/uploads.module';
import { DeliveryModule } from '../delivery/delivery.module';
import { PrismaModule } from '../prisma/prisma.module';
import { VerificationController } from './verification.controller';
import { VerificationService } from './verification.service';
import { VerifyNowService } from './verifynow.service';

@Module({
  imports: [AuthModule, UploadsModule, DeliveryModule, PrismaModule],
  controllers: [VerificationController],
  providers: [VerificationService, VerifyNowService],
})
export class VerificationModule {}
