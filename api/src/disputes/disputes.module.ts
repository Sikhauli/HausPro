import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { IdempotencyService } from '../common/idempotency.service';
import { DisputesController } from './disputes.controller';
import { DisputesService } from './disputes.service';

@Module({
  imports: [AuthModule],
  controllers: [DisputesController],
  providers: [DisputesService, IdempotencyService],
})
export class DisputesModule {}
