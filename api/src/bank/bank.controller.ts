import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsString, Matches, MaxLength, MinLength, IsOptional, IsIn } from 'class-validator';
import { CurrentUser, JwtGuard } from '../common/auth';
import { BankService } from './bank.service';

class SaveBankAccountDto {
  @IsString() @MinLength(2) @MaxLength(100) accountHolder!: string;
  @IsString() @MinLength(2) @MaxLength(100) bankName!: string;
  @IsOptional() @IsString() @Matches(/^\d{6,20}$/, { message: 'Account number must contain 6–20 digits' }) accountNumber?: string;
  @IsOptional() @IsString() @IsIn(['current', 'savings', 'transmission']) accountType?: string;
  @IsString() @Matches(/^\d{3,12}$/, { message: 'Branch code must contain 3–12 digits' }) branchCode!: string;
  @IsOptional() @IsString() @MaxLength(200) currentPassword?: string;
}

class VerifyPaystackAccountDto {
  @IsString() @Matches(/^[0-9]{3,12}$/) bankCode!: string;
  @IsString() @IsIn(['personal', 'business']) holderType!: 'personal' | 'business';
  @IsString() @IsIn(['identityNumber', 'passportNumber', 'businessRegistrationNumber']) documentType!: 'identityNumber' | 'passportNumber' | 'businessRegistrationNumber';
  @IsString() @MinLength(4) @MaxLength(64) documentNumber!: string;
  @IsString() @MinLength(8) @MaxLength(128) currentPassword!: string;
}

@Controller('bank-account')
@UseGuards(JwtGuard)
export class BankController {
  constructor(private readonly service: BankService) {}
  @Get() get(@CurrentUser() user: any) { return this.service.get(user.sub); }
  @Get('paystack-banks') @Throttle({ default: { limit: 20, ttl: 60_000 } })
  listPaystackBanks() { return this.service.listPaystackBanks(); }
  @Post('verify-paystack') @Throttle({ default: { limit: 3, ttl: 60_000 } })
  verifyPaystackAccount(@CurrentUser() user: any, @Body() data: VerifyPaystackAccountDto) { return this.service.verifyPaystackAccount(user.sub, data); }
  @Post() save(@CurrentUser() user: any, @Body() data: SaveBankAccountDto) { return this.service.save(user.sub, data); }
}
