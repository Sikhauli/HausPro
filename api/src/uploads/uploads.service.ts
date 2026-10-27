import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { basename, join } from 'path';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { Socket } from 'net';

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);
  private readonly s3: S3Client;
  
  constructor(private readonly config: ConfigService) {
    this.s3 = new S3Client({
      region: this.config.get<string>('AWS_REGION', 'af-south-1'),
      ...(this.config.get<string>('S3_ENDPOINT') ? { endpoint: this.config.get<string>('S3_ENDPOINT') } : {}),
      forcePathStyle: this.config.get<boolean>('S3_FORCE_PATH_STYLE', false),
    });
  }

  private get useS3() { return Boolean(this.config.get<string>('S3_BUCKET')); }

  private async scan(buffer: Buffer) {
    const mode = this.config.get<string>('MALWARE_SCAN_MODE', 'disabled');
    if (mode === 'disabled') {
      if (this.config.get<string>('NODE_ENV') === 'production') throw new ServiceUnavailableException('Malware scanning must be enabled before production uploads');
      return;
    }
    if (mode !== 'clamd') throw new ServiceUnavailableException('Unsupported malware scanner configuration');
    const host = this.config.get<string>('CLAMD_HOST', '127.0.0.1');
    const port = this.config.get<number>('CLAMD_PORT', 3310);
    await new Promise<void>((resolve, reject) => {
      const socket = new Socket();
      const chunks: Buffer[] = [];
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true; socket.destroy();
        if (error) reject(error);
        else resolve();
      };
      socket.setTimeout(10_000, () => finish(new Error('Malware scanner timed out')));
      socket.on('error', () => finish(new Error('Malware scanner unavailable')));
      socket.on('data', (chunk) => {
        chunks.push(chunk);
        const response = Buffer.concat(chunks).toString('utf8');
        if (response.includes(' OK')) finish();
        else if (response.includes(' FOUND')) finish(new BadRequestException('Uploaded file was flagged by malware scanning'));
        else if (response.includes('ERROR')) finish(new ServiceUnavailableException('Malware scanner rejected the file stream'));
      });
      socket.connect(port, host, () => {
        socket.write(Buffer.from('zINSTREAM\0'));
        const header = Buffer.alloc(4); header.writeUInt32BE(buffer.length, 0);
        socket.write(header); socket.write(buffer); socket.write(Buffer.alloc(4));
      });
    });
  }

  private stripImageMetadata(buffer: Buffer, mimeType: string): Buffer {
    if (mimeType === 'image/jpeg') {
      if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) throw new BadRequestException('Malformed JPEG image');
      const parts: Buffer[] = [buffer.subarray(0, 2)];
      let offset = 2; let foundEoi = false;
      while (offset < buffer.length) {
        const markerStart = offset;
        if (buffer[offset] !== 0xff) throw new BadRequestException('Malformed JPEG marker sequence');
        while (offset < buffer.length && buffer[offset] === 0xff) offset++;
        if (offset >= buffer.length) throw new BadRequestException('Truncated JPEG marker');
        const marker = buffer[offset++];
        if (marker === 0xda) {
          const scan = buffer.subarray(markerStart);
          if (!scan.includes(Buffer.from([0xff, 0xd9]))) throw new BadRequestException('JPEG end marker is missing');
          parts.push(scan); foundEoi = true; break; // entropy-coded image data follows
        }
        if (marker === 0xd9) { parts.push(buffer.subarray(markerStart, offset)); foundEoi = true; break; }
        const standalone = marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8);
        let end = offset;
        if (!standalone) {
          if (offset + 2 > buffer.length) throw new BadRequestException('Truncated JPEG segment');
          const length = buffer.readUInt16BE(offset);
          if (length < 2 || offset + length > buffer.length) throw new BadRequestException('Invalid JPEG segment length');
          end = offset + length;
        }
        // APP1 contains EXIF/XMP GPS metadata; APP13 contains IPTC metadata;
        // COM may contain personal information. Keep color-profile/JFIF segments.
        if (![0xe1, 0xed, 0xfe].includes(marker)) parts.push(buffer.subarray(markerStart, end));
        offset = end;
      }
      if (!foundEoi) throw new BadRequestException('JPEG end marker is missing');
      return Buffer.concat(parts);
    }

    if (mimeType === 'image/png') {
      const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (buffer.length < 20 || !buffer.subarray(0, 8).equals(signature)) throw new BadRequestException('Malformed PNG image');
      const parts: Buffer[] = [buffer.subarray(0, 8)];
      const privateChunks = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);
      let offset = 8; let foundEnd = false;
      while (offset + 12 <= buffer.length) {
        const length = buffer.readUInt32BE(offset);
        const type = buffer.toString('ascii', offset + 4, offset + 8);
        const end = offset + 12 + length;
        if (end > buffer.length) throw new BadRequestException('Invalid PNG chunk length');
        if (!privateChunks.has(type)) parts.push(buffer.subarray(offset, end));
        offset = end;
        if (type === 'IEND') { foundEnd = true; break; }
      }
      if (!foundEnd) throw new BadRequestException('PNG end marker is missing');
      return Buffer.concat(parts);
    }

    if (mimeType === 'image/webp') {
      if (buffer.length < 20 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') throw new BadRequestException('Malformed WebP image');
      const parts: Buffer[] = [buffer.subarray(0, 12)];
      let offset = 12; let stripped = false;
      while (offset + 8 <= buffer.length) {
        const chunkStart = offset; const type = buffer.toString('ascii', offset, offset + 4); const length = buffer.readUInt32LE(offset + 4);
        const paddedLength = length + (length % 2); const end = offset + 8 + paddedLength;
        if (end > buffer.length) throw new BadRequestException('Invalid WebP chunk length');
        if (type === 'EXIF' || type === 'XMP ') { stripped = true; offset = end; continue; }
        const chunk = Buffer.from(buffer.subarray(chunkStart, end));
        // VP8X feature bits advertise optional EXIF (0x08) and XMP (0x04) chunks.
        if (type === 'VP8X' && length >= 10) chunk[8] = chunk[8] & ~0x0c;
        parts.push(chunk); offset = end;
      }
      if (offset !== buffer.length) throw new BadRequestException('Malformed trailing WebP data');
      const result = Buffer.concat(parts);
      result.writeUInt32LE(result.length - 8, 4);
      return result;
    }
    throw new BadRequestException('Only JPEG, PNG and WebP images are supported');
  }

  async save(file: Express.Multer.File, prefix?: string): Promise<string> {
    if (!file?.buffer?.length) throw new BadRequestException('Empty upload is not allowed');
    try {
      await this.scan(file.buffer);
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof ServiceUnavailableException) throw error;
      this.logger.error('upload.scan_failed mode=' + this.config.get<string>('MALWARE_SCAN_MODE', 'disabled'));
      throw new ServiceUnavailableException('Image scanning is unavailable. Check the malware scanner configuration and retry.');
    }
    const sanitizedBuffer = this.stripImageMetadata(file.buffer, file.mimetype);
    const safeOriginalName = basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'upload.bin';
    const safePrefix = prefix ? `${prefix.replace(/[^a-zA-Z0-9-]/g, '')}-` : '';
    const name = `${safePrefix}${randomUUID()}-${safeOriginalName}`;
    if (this.useS3) {
      try {
        const bucket = this.config.getOrThrow<string>('S3_BUCKET');
        await this.s3.send(new PutObjectCommand({
          Bucket: bucket, Key: name, Body: sanitizedBuffer, ContentLength: sanitizedBuffer.length,
          ContentType: file.mimetype, ServerSideEncryption: 'AES256',
          Metadata: { 'original-name': safeOriginalName, 'malware-scan': this.config.get<string>('MALWARE_SCAN_MODE', 'disabled') },
        }));
      } catch (error) {
        const detail = error instanceof Error ? error.name : 'UnknownStorageError';
        this.logger.error('upload.object_storage_failed errorType=' + detail);
        throw new ServiceUnavailableException('Image storage is unavailable. Check the staging object-storage configuration and retry.');
      }
    } else {
      const dir = this.config.get<string>('UPLOAD_DIR', './storage');
      try {
        await mkdir(dir, { recursive: true });
        await writeFile(join(dir, name), sanitizedBuffer, { flag: 'wx', mode: 0o640 });
      } catch (error) {
        const detail = error instanceof Error ? error.name : 'UnknownStorageError';
        this.logger.error('upload.local_storage_failed errorType=' + detail);
        throw new ServiceUnavailableException('Local image storage is unavailable. Check UPLOAD_DIR permissions and retry.');
      }
    }
    return `/uploads/${name}`;
  }

  /** Remove an uploaded object when its database record could not be committed. */
  async deleteManagedUpload(path: string): Promise<void> {
    if (!path.startsWith('/uploads/')) throw new BadRequestException('Invalid managed upload path');
    const filename = path.slice('/uploads/'.length);
    if (!filename || filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
      throw new BadRequestException('Invalid managed upload filename');
    }

    if (this.useS3) {
      await this.s3.send(new DeleteObjectCommand({
        Bucket: this.config.getOrThrow<string>('S3_BUCKET'),
        Key: filename,
      }));
      return;
    }

    const dir = this.config.get<string>('UPLOAD_DIR', './storage');
    try {
      await unlink(join(dir, filename));
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error;
    }
  }

  hasValidImageSignature(buffer: Buffer, mimeType: string): boolean {
    if (mimeType === 'image/jpeg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (mimeType === 'image/png') return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (mimeType === 'image/webp') return buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
    return false;
  }

  async signedUrl(path: string, ttlSeconds = 600): Promise<string> {
    if (!path.startsWith('/uploads/')) throw new Error('Invalid managed upload path');
    const filename = path.slice('/uploads/'.length);
    if (!filename || filename.includes('/') || filename.includes('\\') || filename.includes('..')) throw new Error('Invalid managed upload filename');
    if (this.useS3) {
      return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.config.getOrThrow<string>('S3_BUCKET'), Key: filename }), { expiresIn: Math.min(600, Math.max(30, ttlSeconds)) });
    }
    const expires = Math.floor(Date.now() / 1000) + Math.min(600, Math.max(30, ttlSeconds));
    const secret = this.config.get<string>('UPLOAD_SIGNING_SECRET') || this.config.getOrThrow<string>('JWT_SECRET');
    const signature = createHmac('sha256', secret).update(`${filename}:${expires}`).digest('hex');
    return `/uploads/${filename}?expires=${expires}&signature=${signature}`;
  }

  verifyLocalSignature(filename: string, expires: number, signature: string): boolean {
    if (this.useS3) return false;
    if (!filename || filename.includes('/') || filename.includes('\\') || filename.includes('..') || !Number.isSafeInteger(expires)) return false;
    if (expires < Math.floor(Date.now() / 1000) || expires > Math.floor(Date.now() / 1000) + 600) return false;
    const secret = this.config.get<string>('UPLOAD_SIGNING_SECRET') || this.config.getOrThrow<string>('JWT_SECRET');
    const expected = createHmac('sha256', secret).update(`${filename}:${expires}`).digest('hex');
    const a = Buffer.from(signature, 'hex'); const b = Buffer.from(expected, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
