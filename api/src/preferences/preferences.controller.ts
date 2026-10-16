import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser, JwtGuard } from '../common/auth';
import { UpdatePreferencesDto } from './preferences.dto';
import { PreferencesService } from './preferences.service';
@Controller('preferences/notifications')
@UseGuards(JwtGuard)
export class PreferencesController {
  constructor(private readonly service: PreferencesService) {}
  @Get() get(@CurrentUser() user: { sub: string }) { return this.service.get(user.sub); }
  @Patch() update(@CurrentUser() user: { sub: string }, @Body() dto: UpdatePreferencesDto) { return this.service.update(user.sub, dto); }
}
