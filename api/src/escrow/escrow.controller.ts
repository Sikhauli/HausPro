import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsArray, IsString, IsUUID, ArrayMaxSize, ArrayMinSize, IsOptional } from 'class-validator';
import { AuthUser, CurrentUser, JwtGuard } from '../common/auth';
import { UploadsService } from '../uploads/uploads.service';
import { IdempotencyService } from '../common/idempotency.service';
import { EscrowService } from './escrow.service';

class SubmitProofDto {
  @IsUUID()
  jobId!: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(5)
  @IsString({ each: true })
  photo_urls!: string[];
}

class ConfirmCompletionDto {
  @IsUUID()
  p_escrow_id!: string;
}

class UploadProofPhotoDto {
  @IsUUID()
  jobId!: string;

  @IsOptional()
  file?: unknown;
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

@Controller('escrow')
@UseGuards(JwtGuard)
export class EscrowController {
  constructor(
    private readonly service: EscrowService,
    private readonly uploads: UploadsService,
    private readonly idem: IdempotencyService,
  ) {}

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.get(user.sub, id);
  }

  /** Upload two proof image. The returned server path, not the device's file:// URI, is submitted as proof. */
  @Post('proof-photo')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    fileFilter: (_request, file, callback) => {
      if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
        return callback(new BadRequestException('Only JPEG, PNG and WebP images are allowed'), false);
      }
      callback(null, true);
    },
  }))
  async uploadProofPhoto(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
    @Body() data: UploadProofPhotoDto,
  ) {

    if (!file) throw new BadRequestException('An image file is required');
    await this.service.assertCanUploadProof(user.sub, data.jobId);
    if (!this.uploads.hasValidImageSignature(file.buffer, file.mimetype)) {
      throw new BadRequestException('The uploaded file contents do not match a supported image type');
    }
    return { url: await this.uploads.save(file, data.jobId) };
  }


  @Post('proof')
  async proof(@CurrentUser() user: AuthUser, @Body() data: SubmitProofDto, @Headers('idempotency-key') key?: string) {
    const route = 'POST /escrow/proof';
    const idemKey = key?.trim();
    const cached = await this.idem.begin(idemKey, user.sub, route, data);
    if (cached) return cached.responseJson;
    let out;
    try {
      out = await this.service.proof(user.sub, data);
    } catch (error) {
      try { await this.idem.abort(idemKey, user.sub, route); } catch { /* stale-key expiry is the recovery path */ }
      throw error;
    }
    await this.idem.finish(idemKey, user.sub, route, 201, out);
    return out;
  }

  @Post('confirm-completion')
  async confirm(@CurrentUser() user: AuthUser, @Body() data: ConfirmCompletionDto, @Headers('idempotency-key') key?: string) {
    const route = 'POST /escrow/confirm-completion';
    const idemKey = key?.trim();
    const cached = await this.idem.begin(idemKey, user.sub, route, data);
    if (cached) return cached.responseJson;
    let out;
    try {
      out = await this.service.confirm(user.sub, data);
    } catch (error) {
      try { await this.idem.abort(idemKey, user.sub, route); } catch { /* stale-key expiry is the recovery path */ }
      throw error;
    }
    await this.idem.finish(idemKey, user.sub, route, 201, out);
    return out;
  }
}
