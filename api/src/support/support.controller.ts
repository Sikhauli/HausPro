import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, JwtGuard, AuthUser } from '../common/auth';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { ReplyTicketDto } from './dto/reply-ticket.dto';
import { SupportService } from './support.service';

@Controller('support/tickets')
@UseGuards(JwtGuard)
export class SupportController {
  constructor(private readonly support: SupportService) {}
  @Get() list(@CurrentUser() user: AuthUser) { return this.support.list(user.sub); }
  @Post() create(@CurrentUser() user: AuthUser, @Body() dto: CreateTicketDto) { return this.support.create(user.sub, dto); }
  @Get(':id') get(@CurrentUser() user: AuthUser, @Param('id') id: string) { return this.support.get(user.sub, id); }
  @Post(':id/messages') reply(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ReplyTicketDto) { return this.support.reply(user.sub, id, dto.body); }
}
