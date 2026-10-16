import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UploadsModule } from '../uploads/uploads.module';
import { DeliveryModule } from '../delivery/delivery.module';
import { EscrowController } from './escrow.controller';
import { EscrowService } from './escrow.service';

@Module({
  imports: [AuthModule, UploadsModule, DeliveryModule],
  controllers: [EscrowController],
  providers: [EscrowService],
})
export class EscrowModule {}
