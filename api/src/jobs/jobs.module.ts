import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { IdempotencyService } from '../common/idempotency.service';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { UploadsModule } from '../uploads/uploads.module';

@Module({
  imports: [AuthModule, UploadsModule],
  controllers: [JobsController],
  providers: [JobsService, IdempotencyService],
})
export class JobsModule {}
