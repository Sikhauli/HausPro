import { Body, Controller, Get, Headers, Param, Post, UseGuards } from '@nestjs/common';
import { IsString, IsUUID, MinLength, MaxLength } from 'class-validator';
import { CurrentUser, JwtGuard } from '../common/auth';
import { IdempotencyService } from '../common/idempotency.service';
import { DisputesService } from './disputes.service';

class OpenDisputeDto { 
    @IsUUID() 
    job_id!:string; 
    
    @IsString() 
    @MinLength(5)
    @MaxLength(2000)
    reason!:string; 
}

@Controller('disputes') 
@UseGuards(JwtGuard)
export class DisputesController { 
    constructor(
        private readonly service:DisputesService,
        private readonly idem:IdempotencyService
    ){} 
    
    @Get() 
    list(@CurrentUser()u:any){return this.service.list(u.sub)}

    @Post() 
    async open(@CurrentUser()u:any,@Body()d:OpenDisputeDto,@Headers('idempotency-key')key?:string){
        const route='POST /disputes';
        const idemKey=key?.trim();
        const cached=await this.idem.begin(idemKey,u.sub,route,d);
        if(cached)return cached.responseJson;
        let out;
        try{
            out=await this.service.open(u.sub,d);
        }catch(error){
            try{await this.idem.abort(idemKey,u.sub,route)}catch{/* stale-key expiry is the recovery path */}
            throw error;
        }
        await this.idem.finish(idemKey,u.sub,route,201,out);
        return out;
    }

    @Get(':id') 
    get(@CurrentUser()u:any,@Param('id')id:string){
        return this.service.get(u.sub,id)
    } 
}
