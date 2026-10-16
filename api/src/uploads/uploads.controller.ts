import {
    Controller,
    Get,
    Param,
    Query,
    Res,
    NotFoundException,
    ForbiddenException,
  } from '@nestjs/common';
  import { Response } from 'express';
  import { createReadStream, existsSync } from 'fs';
  import { basename, join } from 'path';
  import { ConfigService } from '@nestjs/config';
  import { UploadsService } from './uploads.service';
  
  @Controller('uploads')
  export class UploadsController {
    constructor(
      private readonly uploads: UploadsService,
      private readonly config: ConfigService,
    ) {}
  
    @Get(':file')
    async serve(
      @Param('file') file: string,
      @Query('expires') expires: string,
      @Query('signature') signature: string,
      @Res() res: Response,
    ) {
      // S3 mode is handled by pre-signed URLs straight to S3 — nothing to serve here.
      // If you're using S3, this controller will never be hit for those files.
  
      // 1. Guard against path traversal
      const safe = basename(file);
      if (safe !== file) throw new ForbiddenException('Invalid filename');
  
      // 2. Validate signature + expiry
      const expiresNum = Number(expires);
      if (!signature || !this.uploads.verifyLocalSignature(safe, expiresNum, signature)) {
        throw new ForbiddenException('Invalid or expired signature');
      }
  
      // 3. Resolve on disk
      const dir = this.config.get<string>('UPLOAD_DIR', './storage');
      const fullPath = join(dir, safe);
      if (!existsSync(fullPath)) throw new NotFoundException('File not found');
  
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

      // 4. Serve
      res.setHeader('Content-Type', mimeFromFilename(safe));
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader('Content-Disposition', 'inline');
      createReadStream(fullPath).pipe(res);
    }
  }
  
  function mimeFromFilename(file: string): string {
    const ext = file.slice(file.lastIndexOf('.')).toLowerCase();
    switch (ext) {
      case '.png':  return 'image/png';
      case '.webp': return 'image/webp';
      case '.gif':  return 'image/gif';
      case '.pdf':  return 'application/pdf';
      case '.jpg':
      case '.jpeg':
      default:      return 'image/jpeg';
    }
  }