import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import { IsEnum } from 'class-validator';
import { Transform } from 'class-transformer';
import { Role } from '@prisma/client';
import { CurrentUser, JwtGuard, AuthUser } from '../common/auth';
import { UsersService } from './users.service';
import { UpdateProfileDto } from './update-profile.dto';

class RoleDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsEnum(Role)
  role!: Role;
}

@Controller('profiles')
@UseGuards(JwtGuard)
export class UsersController {
  constructor(private readonly service: UsersService) {}

  @Post('role')
  setRole(@CurrentUser() user: AuthUser, @Body() data: RoleDto) {
    return this.service.setMyRole(user.sub, data.role);
  }

  @Get('me')
  profile(@CurrentUser() user: AuthUser) {
    return this.service.profile(user.sub);
  }

  @Patch('me')
  updateProfile(@CurrentUser() user: AuthUser, @Body() data: UpdateProfileDto) {
    return this.service.updateProfile(user.sub, data);
  }
}
