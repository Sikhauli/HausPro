import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BankController } from './bank.controller';
import { BankService } from './bank.service';

@Module({
  imports: [AuthModule],
  controllers: [BankController],
  providers: [BankService],
  exports: [BankService],
})
export class BankModule {}
