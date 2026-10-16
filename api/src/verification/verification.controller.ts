import { BadRequestException, Body, Controller, Get, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsArray, IsEnum, IsIn, IsOptional, IsString } from 'class-validator';
import { VerificationAssetKind } from '@prisma/client';
import { AuthUser, CurrentUser, JwtGuard } from '../common/auth';
import { UploadsService } from '../uploads/uploads.service';
import { VerificationService } from './verification.service';

class OtpDto { @IsString() code!:string; }
class SubmitDto { @IsArray() @IsString({each:true}) skills!:string[]; }
class AssetDto { @IsEnum(VerificationAssetKind) kind!:VerificationAssetKind; @IsOptional() @IsString() @IsIn(['front','back']) side?:'front'|'back'; @IsOptional() @IsString() uri?:string; }

@Controller('verification') @UseGuards(JwtGuard)
export class VerificationController {
  constructor(private readonly service:VerificationService,private readonly uploads:UploadsService){}
  @Get('me') mine(@CurrentUser()u:AuthUser){return this.service.mine(u.sub)}
  @Post() create(@CurrentUser()u:AuthUser){return this.service.create(u.sub)}
  @Post('phone-otp') @Throttle({ default: { limit: 10, ttl: 60_000 } }) phone(@CurrentUser()u:AuthUser,@Body()d:OtpDto){return this.service.phoneOtp(u.sub,d.code)}
  @Post('phone-otp/resend') @Throttle({ default: { limit: 3, ttl: 60_000 } }) resend(@CurrentUser()u:AuthUser){return this.service.resendPhoneOtp(u.sub)}
  @Post('submit') submit(@CurrentUser()u:AuthUser,@Body()d:SubmitDto){return this.service.submit(u.sub,d.skills)}
  @Post('photo') @Throttle({ default: { limit: 10, ttl: 60_000 } }) @UseInterceptors(FileInterceptor('file',{limits:{fileSize:8*1024*1024},fileFilter:(_r,file,cb)=>{const allowed=new Set(['image/jpeg','image/png','image/webp']);if(!allowed.has(file.mimetype))return cb(new BadRequestException('Only JPEG, PNG and WebP images are allowed'),false);cb(null,true)}}))
  async photo(@CurrentUser()u:AuthUser,@UploadedFile()file:Express.Multer.File,@Body()d:AssetDto){if(!file)throw new BadRequestException('File is required');if(!this.uploads.hasValidImageSignature(file.buffer,file.mimetype))throw new BadRequestException('The uploaded file contents do not match a supported image type');const url=await this.uploads.save(file);const kind = d.kind === VerificationAssetKind.ID && d.side === 'front' ? VerificationAssetKind.ID_FRONT : d.kind === VerificationAssetKind.ID && d.side === 'back' ? VerificationAssetKind.ID_BACK : d.kind;return this.service.asset(u.sub,kind,url)}
}
