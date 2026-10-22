import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PaymentsController } from './payments.controller';
import { PaymentsWebhookController } from './payments.webhook.controller';
import { PaymentsService } from './payments.service';
import { StitchService } from './stitch.service';
import { PayoutService } from './payout.service';
import { IdempotencyService } from '../common/idempotency.service';
import { BankModule } from '../bank/bank.module';
import { DeliveryModule } from '../delivery/delivery.module';

@Module({
  imports: [AuthModule, BankModule, DeliveryModule],
  controllers: [PaymentsController, PaymentsWebhookController],
  providers: [PaymentsService, StitchService, PayoutService, IdempotencyService],
  exports: [PayoutService, StitchService],
})
export class PaymentsModule {}
