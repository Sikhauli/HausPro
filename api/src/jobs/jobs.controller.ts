import { BadRequestException, Body, Controller, Get, Headers, Param, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { Role } from '@prisma/client';
import { IsInt, IsOptional, IsString, IsUUID, Min, MinLength, MaxLength } from 'class-validator';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthUser, CurrentUser, JwtGuard, Roles, RolesGuard } from '../common/auth';
import { IdempotencyService } from '../common/idempotency.service';
import { JobsService } from './jobs.service';
import { UploadsService } from '../uploads/uploads.service';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

class JobDto {
  @IsString() @MinLength(2) title!: string;
  @IsString() @MinLength(5) description!: string;
  @IsOptional() @IsString() location?: string;
  @IsOptional() @IsInt() @Min(0) amountCents?: number;
  @IsOptional() @IsString() @MaxLength(64) clientGeneratedUuid?: string;
}
class CancelJobDto { @IsOptional() @IsString() @MaxLength(500) reason?: string; }
class AcceptQuoteDto {
  @IsUUID() p_quote_id!: string;
  @IsInt() @Min(1) expectedAmountCents!: number;
}
class QuoteDto {
  @IsInt() @Min(1) amountCents!: number;
  @IsOptional() @IsInt() @Min(1) estimatedHours?: number;
  @IsOptional() @IsString() message?: string;
  @IsOptional() @IsString() currency?: string;
}

@Controller('jobs')
@UseGuards(JwtGuard)
export class JobsController {
  constructor(private readonly service: JobsService, private readonly idem: IdempotencyService, private readonly uploads: UploadsService) {}

  @Get()
  @Roles(Role.CLIENT, Role.PRO, Role.ADMIN) 
  @UseGuards(RolesGuard)
  list(@CurrentUser() u: any, @Query('page') page='0', @Query('pageSize') size='20', @Query('search') search?: string, @Query('status') status?: string) {
    const parsedPage = Number(page);
    const parsedSize = Number(size);
    const safePage = Number.isSafeInteger(parsedPage) && parsedPage >= 0 ? Math.min(parsedPage, 100000) : 0;
    const safeSize = Number.isSafeInteger(parsedSize) ? Math.min(Math.max(parsedSize, 1), 100) : 20;
    return this.service.list(u.sub, u.role, safePage, safeSize, search, status);
  }

  @Post()
  @Roles(Role.CLIENT) 
  @UseGuards(RolesGuard)
  async create(@CurrentUser() u: any, @Body() d: JobDto, @Headers('idempotency-key') key?: string) {
    const route = 'POST /jobs';
    const idemKey = key?.trim();
    const cached = await this.idem.begin(idemKey, u.sub, route, d);
    if (cached) return cached.responseJson;

    // Reuse the idempotency key as a durable client-generated job key. This closes
    // the crash window between committing the job and storing the cached response.
    const payload = idemKey ? { ...d, clientGeneratedUuid: d.clientGeneratedUuid || idemKey } : d;
    let out;
    try {
      out = await this.service.create(u.sub, payload);
    } catch (error) {
      try { await this.idem.abort(idemKey, u.sub, route); } catch { /* stale-key expiry is the recovery path if cleanup fails */ }
      throw error;
    }
    await this.idem.finish(idemKey, u.sub, route, 201, out);
    return out;
  }

  @Post(':id/cancel')
  @Roles(Role.CLIENT) @UseGuards(RolesGuard)
  cancel(@CurrentUser() u:any,@Param('id')id:string,@Body()d:CancelJobDto){return this.service.cancel(u.sub,id,d.reason)}

  @Get(':id') get(@CurrentUser() u:any,@Param('id')id:string){return this.service.get(u.sub,u.role,id)}
  @Get(':id/quotes') quotes(@CurrentUser() u:any,@Param('id')id:string){return this.service.quotes(u.sub,u.role,id)}

  @Post(':id/quotes')
  @Roles(Role.PRO) @UseGuards(RolesGuard)
  async quote(@CurrentUser() u: any, @Param('id') id: string, @Body() d: QuoteDto, @Headers('idempotency-key') key?: string) {
    const route = `POST /jobs/${id}/quotes`;
    const idemKey = key?.trim();
    const cached = await this.idem.begin(idemKey, u.sub, route, d);
    if (cached) return cached.responseJson;
    let out;
    try {
      out = await this.service.quote(u.sub, { ...d, jobId: id });
    } catch (error) {
      try { await this.idem.abort(idemKey, u.sub, route); } catch { /* stale-key expiry is the recovery path */ }
      throw error;
    }
    await this.idem.finish(idemKey, u.sub, route, 201, out);
    return out;
  }

  /** Attach a work photo to a job the client owns. Returns the storage path (not a public URL). */
  @Post(':id/images')
  @Roles(Role.CLIENT) @UseGuards(RolesGuard)
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    fileFilter: (_r, file, cb) => {
      if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) return cb(new BadRequestException('Only JPEG, PNG and WebP images are allowed'), false);
      cb(null, true);
    },
  }))
  async addImage(@CurrentUser() u: any, @Param('id') id: string, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('An image file is required');
    if (!this.uploads.hasValidImageSignature(file.buffer, file.mimetype)) {
      throw new BadRequestException('The uploaded file contents do not match a supported image type');
    }
    return this.service.addImage(u.sub, id, file);
  }
  
  @Post(':id/accept-quote')
  @Roles(Role.CLIENT) @UseGuards(RolesGuard)
  async accept(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() data: AcceptQuoteDto, @Headers('idempotency-key') key?: string) {
    const route = `POST /jobs/${id}/accept-quote`;
    const idemKey = key?.trim();
    const payload = { ...data, p_job_id: id };
    const cached = await this.idem.begin(idemKey, u.sub, route, payload);
    if (cached) return cached.responseJson;

    let out;
    try {
      out = await this.service.accept(u.sub, payload);
    } catch (error) {
      try { await this.idem.abort(idemKey, u.sub, route); } catch { /* stale-key expiry is the recovery path */ }
      throw error;
    }
    await this.idem.finish(idemKey, u.sub, route, 201, out);
    return out;
  }
}
