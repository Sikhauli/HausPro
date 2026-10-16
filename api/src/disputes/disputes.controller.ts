import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IsString, IsUUID, MinLength, MaxLength } from 'class-validator';
import { CurrentUser, JwtGuard } from '../common/auth';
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
        private readonly service:DisputesService
    ){} 
    
    @Get() 
    list(@CurrentUser()u:any){return this.service.list(u.sub)}

    @Post() 
    open(@CurrentUser()u:any,@Body()d:OpenDisputeDto){
        return this.service.open(u.sub,d)
    } 

    @Get(':id') 
    get(@CurrentUser()u:any,@Param('id')id:string){
        return this.service.get(u.sub,id)
    } 
}
