import { Body, Controller, Get, Headers, Param, Post, UseGuards } from '@nestjs/common';
import { IsUUID } from 'class-validator';
import { AuthUser, CurrentUser, JwtGuard } from '../common/auth';
import { IdempotencyService } from '../common/idempotency.service';
import { PaymentsService } from './payments.service';
import { PayoutService } from './payout.service';

class CreatePaymentDto {
  @IsUUID() jobId!: string;
  @IsUUID() quoteId!: string;
}

@Controller('payments')
@UseGuards(JwtGuard)
export class PaymentsController {
  constructor(private readonly service: PaymentsService, private readonly payoutService: PayoutService, private readonly idem: IdempotencyService) {}

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() data: CreatePaymentDto, @Headers('idempotency-key') key?: string) {
    const route = 'POST /payments';
    const idemKey = key?.trim();
    const cached = await this.idem.begin(idemKey, user.sub, route, data);
    if (cached) return cached.responseJson;
    let out;
    try {
      out = await this.service.create(user.sub, data);
    } catch (error) {
      try { await this.idem.abort(idemKey, user.sub, route); } catch { /* stale-key expiry is the recovery path */ }
      throw error;
    }
    await this.idem.finish(idemKey, user.sub, route, 201, out);
    return out;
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
