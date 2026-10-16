import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, JwtGuard } from '../common/auth';
import { ChatService } from './chat.service';
class CreateChatDto { @IsString() participantId!: string; @IsOptional() @IsString() jobId?: string; }
class MessageDto { @IsString() @MinLength(1) @MaxLength(4000) body!: string; }
@Controller('chats') @UseGuards(JwtGuard)
export class ChatController {
 constructor(private readonly service: ChatService) {}
 @Get() list(@CurrentUser() u:any) { return this.service.list(u.sub); }
 @Get(':id') get(@CurrentUser() u:any,@Param('id') id:string) { return this.service.get(u.sub,id); }
 @Post() create(@CurrentUser() u:any,@Body() d:CreateChatDto) { return this.service.create(u.sub,d.participantId,d.jobId); }
 @Get(':id/messages') messages(@CurrentUser() u:any,@Param('id') id:string,@Query('before') before?:string) { return this.service.messages(u.sub,id,before); }
 @Post(':id/messages') send(@CurrentUser() u:any,@Param('id') id:string,@Body() d:MessageDto) { return this.service.send(u.sub,id,d.body); }
 @Patch(':id/read') read(@CurrentUser() u:any,@Param('id') id:string) { return this.service.read(u.sub,id); }
}
