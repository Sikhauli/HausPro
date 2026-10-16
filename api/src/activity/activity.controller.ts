import {Controller, Get, UseGuards, Query} from '@nestjs/common';
import {CurrentUser,JwtGuard} from '../common/auth';
import {ActivityService} from './activity.service';

@Controller('activity')
@UseGuards(JwtGuard)
export class ActivityController{
    constructor(private s:ActivityService){}
    
    @Get('list')
    list(@CurrentUser()u:any){
        return this.s.list(u.sub)
    }
    @Get('earnings')
    earnings(@CurrentUser()u:any){
        return this.s.earnings(u.sub)
    }
    
    @Get('bids')
    bids(@CurrentUser()u:any){
        return this.s.bids(u.sub)
    }

    @Get()
    feed(@CurrentUser()u:any,@Query('limit')limit?:string){
        const n=Number(limit);
        return this.s.feed(u.sub,Number.isSafeInteger(n)&&n>0?n:100)
    }
}