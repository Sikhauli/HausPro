import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Role, VerificationStatus } from '@prisma/client';
import { CurrentUser, JwtGuard, Roles, RolesGuard } from '../common/auth';
import { AdminService } from './admin.service';
import { PayoutService } from '../payments/payout.service';

class ReviewVerificationDto { @IsEnum(VerificationStatus) status!:VerificationStatus; @IsOptional() @IsString() reason?:string; }
class RoleDto { @IsEnum(Role) role!:Role; }
class ReviewDisputeDto { @IsString() @MinLength(5) @MaxLength(1000) note!: string; }

@Controller('admin') @UseGuards(JwtGuard,RolesGuard) @Roles(Role.ADMIN)
export class AdminController {
  constructor(private readonly service:AdminService, private readonly payouts:PayoutService){}
  @Get('dashboard') dashboard(@CurrentUser()u:any){return this.service.dashboard(u.sub)}
  @Get('users') users(@CurrentUser()u:any){return this.service.users(u.sub)}
  @Get('jobs') jobs(@CurrentUser()u:any){return this.service.jobs(u.sub)}
  @Get('verifications') verifications(@CurrentUser()u:any){return this.service.verifications(u.sub)}
  @Get('reconciliation') reconciliation(@CurrentUser()u:any){return this.service.reconciliation(u.sub)}
  @Get('reports') reports(@CurrentUser()u:any){return this.service.reports(u.sub)}
  @Get('ledger') ledger(@CurrentUser()u:any, @Query('jobId') jobId?: string, @Query('page') page='0', @Query('pageSize') pageSize='50') {
    const parsedPage = Number(page);
    const parsedSize = Number(pageSize);
    const safePage = Number.isSafeInteger(parsedPage) && parsedPage >= 0 ? Math.min(parsedPage, 100000) : 0;
    const safeSize = Number.isSafeInteger(parsedSize) ? Math.min(Math.max(parsedSize, 1), 100) : 50;
    return this.service.ledger(u.sub, jobId, safePage, safeSize);
  }
  @Post('reconciliation/payouts/:id/retry') retryPayout(@CurrentUser()u:any,@Param('id')id:string){return this.payouts.retryFailedPayout(u.sub,id)}
  @Patch('reports/:id/resolve-release') resolveRelease(@CurrentUser()u:any,@Param('id')id:string,@Body()d:ReviewDisputeDto){return this.payouts.resolveDisputeRelease(u.sub,id,d.note)}
  @Patch('reports/:id/resolve-no-action') resolveNoAction(@CurrentUser()u:any,@Param('id')id:string,@Body()d:ReviewDisputeDto){return this.payouts.resolveDisputeNoAction(u.sub,id,d.note)}
  @Patch('reports/:id/resolve-refund') resolveRefund(@CurrentUser()u:any,@Param('id')id:string,@Body()d:ReviewDisputeDto){return this.payouts.resolveDisputeRefund(u.sub,id,d.note)}
  @Patch('reports/:id/review') reviewDispute(@CurrentUser()u:any,@Param('id')id:string,@Body()d:ReviewDisputeDto){return this.service.markDisputeUnderReview(u.sub,id,d.note)}
  @Patch('verifications/:id/review') review(@CurrentUser()u:any,@Param('id')id:string,@Body()d:ReviewVerificationDto){return this.service.reviewVerification(u.sub,id,d.status,d.reason)}
  @Patch('users/:id/role') setRole(@CurrentUser()u:any,@Param('id')id:string,@Body()d:RoleDto){return this.service.setUserRole(u.sub,id,d.role)}
}
