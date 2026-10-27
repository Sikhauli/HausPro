import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BankController } from './bank.controller';
import { BankService } from './bank.service';
import { PaystackService } from '../payments/paystack.service';

@Module({
  imports: [AuthModule],
  controllers: [BankController],
  providers: [BankService, PaystackService],
  exports: [BankService],
})
export class BankModule {}
