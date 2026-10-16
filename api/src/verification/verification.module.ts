import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UploadsModule } from '../uploads/uploads.module';
import { DeliveryModule } from '../delivery/delivery.module';
import { VerificationController } from './verification.controller';
import { VerificationService } from './verification.service';

@Module({
  imports: [AuthModule, UploadsModule, DeliveryModule],
  controllers: [VerificationController],
  providers: [VerificationService],
})
export class VerificationModule {}
