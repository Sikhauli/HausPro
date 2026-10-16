import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IsUUID } from 'class-validator';
import { AuthUser, CurrentUser, JwtGuard } from '../common/auth';
import { PaymentsService } from './payments.service';
import { PayoutService } from './payout.service';

class CreatePaymentDto {
  @IsUUID() jobId!: string;
  @IsUUID() quoteId!: string;
}

@Controller('payments')
@UseGuards(JwtGuard)
export class PaymentsController {
  constructor(private readonly service: PaymentsService, private readonly payoutService: PayoutService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() data: CreatePaymentDto) {
    return this.service.create(user.sub, data);
  }

  @Get('history')
  history(@CurrentUser() user: AuthUser) { return this.service.history(user.sub); }

  @Get('payouts')
  payouts(@CurrentUser() user: AuthUser) { return this.payoutService.listPayoutsForProfessional(user.sub); }

  @Get('refunds')
  refunds(@CurrentUser() user: AuthUser) { return this.payoutService.listRefundsForClient(user.sub); }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.get(user.sub, id);
  }

  @Post(':id/mock-confirm')
  mock(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.mockConfirm(user.sub, id);
  }
}
