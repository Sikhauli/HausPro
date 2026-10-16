import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, JwtGuard } from '../common/auth';
import { NotificationsService } from './notifications.service';
import { IsIn, IsString, MaxLength } from 'class-validator';

class PushTokenDto { @IsString() @MaxLength(300) token!: string; @IsString() @IsIn(['ios', 'android']) platform!: string; }
class RemovePushTokenDto { @IsString() @MaxLength(300) token!: string; }

@Controller('notifications')
@UseGuards(JwtGuard)
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}
  @Delete('devices/current') removeCurrentDevice(@CurrentUser() u: any, @Body() data: RemovePushTokenDto) { return this.service.removeCurrentDevice(u.sub, data.token); }
  @Post('devices') registerDevice(@CurrentUser() u: any, @Body() data: PushTokenDto) { return this.service.registerDevice(u.sub, data.token, data.platform); }
  @Delete('devices/:id') removeDevice(@CurrentUser() u: any, @Param('id') id: string) { return this.service.removeDevice(u.sub, id); }
  @Get() list(@CurrentUser() u: any, @Query('cursor') cursor?: string) { return this.service.list(u.sub, cursor); }
  @Patch(':id/read') read(@CurrentUser() u: any, @Param('id') id: string) { return this.service.read(u.sub, id); }
  @Patch('read-all') readAll(@CurrentUser() u: any) { return this.service.readAll(u.sub); }
  @Delete(':id') remove(@CurrentUser() u: any, @Param('id') id: string) { return this.service.remove(u.sub, id); }
}
