import { ServiceUnavailableException } from '@nestjs/common';
import { mkdtemp, readFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { ConfigService } from '@nestjs/config';
import { UploadsService } from './uploads.service';

describe('UploadsService image metadata stripping', () => {
  const service = new UploadsService({ get: (_key: string, fallback?: unknown) => fallback } as ConfigService);
  const strip = (buffer: Buffer, mime: string) => (service as any).stripImageMetadata(buffer, mime) as Buffer;

  it('removes JPEG EXIF APP1 segments while preserving image data', () => {
    const jpeg = Buffer.from([
      0xff, 0xd8,
      0xff, 0xe1, 0x00, 0x06, 0x45, 0x58, 0x49, 0x46,
      0xff, 0xda, 0x00, 0x02, 0x01, 0x02, 0xff, 0xd9,
    ]);
    const result = strip(jpeg, 'image/jpeg');
    expect(result.includes(Buffer.from('EXIF'))).toBe(false);
    expect(result.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    expect(result.includes(Buffer.from([0xff, 0xda]))).toBe(true);
  });

  it('removes PNG EXIF and textual metadata chunks', () => {
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const chunk = (type: string, data: Buffer) => {
      const header = Buffer.alloc(8); header.writeUInt32BE(data.length, 0); header.write(type, 4, 4, 'ascii');
      return Buffer.concat([header, data, Buffer.alloc(4)]);
    };
    const png = Buffer.concat([signature, chunk('tEXt', Buffer.from('GPS=secret')), chunk('IDAT', Buffer.from([1, 2, 3])), chunk('IEND', Buffer.alloc(0))]);
    const result = strip(png, 'image/png');
    expect(result.includes(Buffer.from('GPS=secret'))).toBe(false);
    expect(result.includes(Buffer.from('IDAT'))).toBe(true);
    expect(result.includes(Buffer.from('IEND'))).toBe(true);
  });

  it('removes WebP EXIF chunks and updates the RIFF length', () => {
    const chunk = (type: string, data: Buffer) => {
      const header = Buffer.alloc(8); header.write(type, 0, 4, 'ascii'); header.writeUInt32LE(data.length, 4);
      return Buffer.concat([header, data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
    };
    const body = Buffer.concat([Buffer.from('WEBP'), chunk('EXIF', Buffer.from('GPS!')), chunk('VP8 ', Buffer.from([1, 2]))]);
    const header = Buffer.alloc(8); header.write('RIFF', 0, 4, 'ascii'); header.writeUInt32LE(body.length, 4);
    const result = strip(Buffer.concat([header, body]), 'image/webp');
    expect(result.includes(Buffer.from('GPS!'))).toBe(false);
    expect(result.readUInt32LE(4)).toBe(result.length - 8);
    expect(result.includes(Buffer.from('VP8 '))).toBe(true);
  });
});


describe('UploadsService operational failures', () => {
  const jpeg = Buffer.from([
    0xff, 0xd8,
    0xff, 0xda, 0x00, 0x02, 0x01, 0x02, 0xff, 0xd9,
  ]);
  const file = { buffer: jpeg, mimetype: 'image/jpeg', originalname: 'photo.jpg' } as Express.Multer.File;


  it('stores a valid image in local development storage', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'hauspro-upload-'));
    try {
      const config = { get: (key: string, fallback?: unknown) =>
        key === 'UPLOAD_DIR' ? dir :
        key === 'MALWARE_SCAN_MODE' ? 'disabled' : fallback,
      } as ConfigService;
      const service = new UploadsService(config);
      const result = await service.save(file);

      expect(result).toMatch(/^\/uploads\//);
      const filename = result.slice('/uploads/'.length);
      const saved = await readFile(join(dir, filename));
      expect(saved.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('removes an uploaded local object during database rollback cleanup', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'hauspro-upload-cleanup-'));
    try {
      const config = { get: (key: string, fallback?: unknown) =>
        key === 'UPLOAD_DIR' ? dir : key === 'MALWARE_SCAN_MODE' ? 'disabled' : fallback,
      } as ConfigService;
      const service = new UploadsService(config);
      const path = await service.save(file);
      const filename = path.slice('/uploads/'.length);
      await service.deleteManagedUpload(path);
      await expect(readFile(join(dir, filename))).rejects.toMatchObject({ code: 'ENOENT' });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects path separators in managed upload cleanup paths', async () => {
    const config = { get: (_key: string, fallback?: unknown) => fallback } as ConfigService;
    const service = new UploadsService(config);
    await expect(service.deleteManagedUpload('/uploads/..\\\\outside.jpg')).rejects.toThrow('Invalid managed upload filename');
    await expect(service.deleteManagedUpload('/uploads/folder\\\\photo.jpg')).rejects.toThrow('Invalid managed upload filename');
  });

  it('returns a service-unavailable error when malware scanning cannot be reached', async () => {
    const config = { get: (key: string, fallback?: unknown) => key === 'MALWARE_SCAN_MODE' ? 'clamd' : fallback } as ConfigService;
    const service = new UploadsService(config);
    jest.spyOn(service as any, 'scan').mockRejectedValue(new Error('connection refused'));

    await expect(service.save(file)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('returns a service-unavailable error when object storage rejects an upload', async () => {
    const config = {
      get: (key: string, fallback?: unknown) => key === 'S3_BUCKET' ? 'hauspro-test' : key === 'MALWARE_SCAN_MODE' ? 'disabled' : fallback,
      getOrThrow: (key: string) => key === 'S3_BUCKET' ? 'hauspro-test' : (() => { throw new Error('Missing config'); })(),
    } as ConfigService;
    const service = new UploadsService(config);
    jest.spyOn(service as any, 'scan').mockResolvedValue(undefined);
    jest.spyOn(service as any, 'stripImageMetadata').mockReturnValue(jpeg);
    jest.spyOn((service as any).s3, 'send').mockRejectedValue(new Error('credentials unavailable'));

    await expect(service.save(file)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
