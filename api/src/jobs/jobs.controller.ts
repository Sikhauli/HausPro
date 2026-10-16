import { Body, Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { IsInt, IsOptional, IsString, Min, MinLength, MaxLength } from 'class-validator';
import { CurrentUser, JwtGuard, Roles, RolesGuard } from '../common/auth';
import { IdempotencyService } from '../common/idempotency.service';
import { JobsService } from './jobs.service';

class JobDto {
  @IsString() @MinLength(2) title!: string;
  @IsString() @MinLength(5) description!: string;
  @IsOptional() @IsString() location?: string;
  @IsOptional() @IsInt() @Min(0) amountCents?: number;
  @IsOptional() @IsString() @MaxLength(64) clientGeneratedUuid?: string;
}
class CancelJobDto { @IsOptional() @IsString() @MaxLength(500) reason?: string; }
class AcceptQuoteDto {
  @IsString() p_quote_id!: string;
  @IsInt() @Min(1) expectedAmountCents!: number;
}
class QuoteDto {
  @IsInt() @Min(1) amountCents!: number;
  @IsOptional() @IsString() message?: string;
  @IsOptional() @IsString() currency?: string;
}

@Controller('jobs')
@UseGuards(JwtGuard)
export class JobsController {
  constructor(private readonly service: JobsService, private readonly idem: IdempotencyService) {}

  @Get()
  @Roles(Role.CLIENT, Role.PRO, Role.ADMIN) 
  @UseGuards(RolesGuard)
  list(@CurrentUser() u: any, @Query('page') page='0', @Query('pageSize') size='20', @Query('search') search?: string, @Query('status') status?: string) {
    const parsedPage = Number(page);
    const parsedSize = Number(size);
    const safePage = Number.isSafeInteger(parsedPage) && parsedPage >= 0 ? Math.min(parsedPage, 100000) : 0;
    const safeSize = Number.isSafeInteger(parsedSize) ? Math.min(Math.max(parsedSize, 1), 100) : 20;
    return this.service.list(u.sub, u.role, safePage, safeSize, search, status);
  }

  @Post()
  @Roles(Role.CLIENT) 
  @UseGuards(RolesGuard)
  async create(@CurrentUser() u: any, @Body() d: JobDto, @Headers('idempotency-key') key?: string) {
    const route = 'POST /jobs';
    const idemKey = key?.trim();
    const cached = await this.idem.begin(idemKey, u.sub, route, d);
    if (cached) return cached.responseJson;

    // Reuse the idempotency key as a durable client-generated job key. This closes
    // the crash window between committing the job and storing the cached response.
    const payload = idemKey ? { ...d, clientGeneratedUuid: d.clientGeneratedUuid || idemKey } : d;
    let out;
    try {
      out = await this.service.create(u.sub, payload);
    } catch (error) {
      try { await this.idem.abort(idemKey, u.sub, route); } catch { /* stale-key expiry is the recovery path if cleanup fails */ }
      throw error;
    }
    await this.idem.finish(idemKey, u.sub, route, 201, out);
    return out;
  }

  @Post(':id/cancel')
  @Roles(Role.CLIENT) @UseGuards(RolesGuard)
  cancel(@CurrentUser() u:any,@Param('id')id:string,@Body()d:CancelJobDto){return this.service.cancel(u.sub,id,d.reason)}

  @Get(':id') get(@CurrentUser() u:any,@Param('id')id:string){return this.service.get(u.sub,u.role,id)}
  @Get(':id/quotes') quotes(@CurrentUser() u:any,@Param('id')id:string){return this.service.quotes(u.sub,u.role,id)}

  @Post(':id/quotes')
  @Roles(Role.PRO) @UseGuards(RolesGuard)
  quote(@CurrentUser() u: any, @Param('id') id: string, @Body() d: QuoteDto) {
    return this.service.quote(u.sub, { ...d, jobId: id });
  }
  
  @Post(':id/accept-quote')
  @Roles(Role.CLIENT) @UseGuards(RolesGuard)
  accept(@CurrentUser()u:any,@Param('id')id:string,@Body()d:{p_quote_id:string},@Headers('idempotency-key')key?:string){return this.service.accept(u.sub,{...d,p_job_id:id})}
}
