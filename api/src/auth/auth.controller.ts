import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Post,
    Param,
    ParseUUIDPipe,
    Req,
    UseGuards,
  } from '@nestjs/common';
  import type { Request } from 'express';
  import { Throttle } from '@nestjs/throttler';
  import { IsString, Length, MinLength } from 'class-validator';
  import {
    ApiBearerAuth,
    ApiOperation,
    ApiResponse,
    ApiTags,
  } from '@nestjs/swagger';
  import { AuthService } from './auth.service';
  import { JwtGuard, CurrentUser } from '../common/auth';
  import { RegisterDto, LoginDto, ForgotPasswordDto, RefreshDto, LogoutDto } from './dto';
  import type { DeviceContext } from './tokens/token.service';
  
  class OtpRequestDto { @IsString() email!: string; }
  class OtpVerifyDto { @IsString() email!: string; @IsString() @Length(6,6) code!: string; }
  class OtpResetDto { @IsString() email!: string; @IsString() @Length(6,6) code!: string; @IsString() @MinLength(8) newPassword!: string; }
  
  function deviceFromRequest(req: Request, dto?: { deviceId?: string; devicePlatform?: string }): DeviceContext {
    return {
      deviceId: dto?.deviceId,
      devicePlatform: (dto?.devicePlatform as DeviceContext['devicePlatform']) ?? undefined,
      userAgent: req.headers['user-agent']?.toString(),
      // Express only trusts forwarded headers when TRUST_PROXY_HOPS is explicitly
      // configured for the deployment; never read X-Forwarded-For directly.
      ip: req.ip || req.socket.remoteAddress || undefined,
    };
  }
  
  @ApiTags('auth')
  @Controller('auth')
  export class AuthController {
    constructor(private readonly auth: AuthService) {}
  
    @Post('register')
    @Throttle({ default: { limit: 5, ttl: 60_000 } })
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Create a new account' })
    @ApiResponse({ status: 201, description: 'Account created; returns tokens.' })
    @ApiResponse({ status: 400, description: 'Validation failed.' })
    @ApiResponse({ status: 409, description: 'Identifier already in use.' })
    register(@Body() dto: RegisterDto, @Req() req: Request) {
      return this.auth.register(dto, deviceFromRequest(req, dto));
    }
  
    @Post('login')
    @Throttle({ default: { limit: 5, ttl: 60_000 } })
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Sign in with email, phone, or username' })
    @ApiResponse({ status: 200, description: 'Signed in; returns tokens.' })
    @ApiResponse({ status: 401, description: 'Invalid credentials.' })
    login(@Body() dto: LoginDto, @Req() req: Request) {
      return this.auth.login(dto.identifier, dto.password, deviceFromRequest(req, dto));
    }
  
    @Post('refresh')
    @Throttle({ default: { limit: 30, ttl: 60_000 } })
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Rotate a refresh token for a fresh pair' })
    @ApiResponse({ status: 200, description: 'New tokens issued.' })
    @ApiResponse({ status: 401, description: 'Refresh token invalid, expired, or reused.' })
    refresh(@Body() dto: RefreshDto, @Req() req: Request) {
      return this.auth.refresh(dto.refreshToken, deviceFromRequest(req, dto));
    }
  
    @Post('logout')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Revoke the current session (or all sessions)' })
    @ApiResponse({ status: 204, description: 'Logged out.' })
    async logout(@Body() dto: LogoutDto) {
      // Optional auth: if you want logout to work even with an expired access
      // token, pass only the refresh token and look up the user from it.
      // If a valid access token is present, we hard-logout everything for safety.
      await this.auth.logout(dto.refreshToken, undefined);
    }
  
    @Post('otp/request')
    @Throttle({ default: { limit: 3, ttl: 60_000 } })
    @HttpCode(HttpStatus.ACCEPTED)
    requestOtp(@Body() dto: OtpRequestDto) { return this.auth.requestPasswordResetOtp(dto.email); }

    @Post('otp/verify')
    @Throttle({ default: { limit: 5, ttl: 60_000 } })
    @HttpCode(HttpStatus.OK)
    verifyOtp(@Body() dto: OtpVerifyDto) { return this.auth.verifyPasswordResetOtp(dto.email, dto.code); }

    @Post('otp/reset')
    @Throttle({ default: { limit: 5, ttl: 60_000 } })
    @HttpCode(HttpStatus.OK)
    resetOtp(@Body() dto: OtpResetDto) { return this.auth.resetPasswordWithOtp(dto.email, dto.code, dto.newPassword); }

    @Post('forgot-password')
    @HttpCode(HttpStatus.ACCEPTED)
    @ApiOperation({ summary: 'Request a password reset email' })
    @ApiResponse({ status: 202, description: 'Request accepted.' })
    async forgot(@Body() dto: ForgotPasswordDto) {
      await this.auth.requestPasswordReset(dto.email);
      return {
        accepted: true,
        message: 'If the account exists, recovery instructions will be sent.',
      };
    }
  
    @Get('sessions')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    sessions(@CurrentUser() user: { sub: string }) {
      return this.auth.sessions(user.sub);
    }

    @Delete('sessions/:id')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    revokeSession(@CurrentUser() user: { sub: string }, @Param('id', new ParseUUIDPipe()) id: string) {
      return this.auth.revokeSession(user.sub, id);
    }

    @Get('me')
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Get the authenticated user profile' })
    me(@CurrentUser() user: { sub: string }) {
      return this.auth.me(user.sub);
    }
  }