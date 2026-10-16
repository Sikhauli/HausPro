import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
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

@Controller('bank-account')
@UseGuards(JwtGuard)
export class BankController {
  constructor(private readonly service: BankService) {}
  @Get() get(@CurrentUser() user: any) { return this.service.get(user.sub); }
  @Post() save(@CurrentUser() user: any, @Body() data: SaveBankAccountDto) { return this.service.save(user.sub, data); }
}
