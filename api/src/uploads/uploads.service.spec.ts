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


describe('UploadsService production configuration guard', () => {
  const makeConfig = (values: Record<string, unknown>) => ({
    get: (key: string, fallback?: unknown) => key in values ? values[key] : fallback,
    getOrThrow: (key: string) => {
      if (!(key in values)) throw new Error(`Missing ${key}`);
      return values[key];
    },
  }) as unknown as ConfigService;

  it('refuses production startup when object storage is not configured', () => {
    expect(() => new UploadsService(makeConfig({ NODE_ENV: 'production', MALWARE_SCAN_MODE: 'clamd', CLAMD_HOST: 'clamd' })))
      .toThrow('S3_BUCKET is required in production');
  });

  it('refuses production startup when malware scanning is disabled', () => {
    expect(() => new UploadsService(makeConfig({
      NODE_ENV: 'production', S3_BUCKET: 'private-bucket', MALWARE_SCAN_MODE: 'disabled',
      CLAMD_HOST: 'clamd', S3_KMS_KEY_ID: 'alias/hauspro-uploads',
    }))).toThrow('Production uploads require MALWARE_SCAN_MODE=clamd');
  });

  it('refuses production startup without a customer-managed KMS key', () => {
    expect(() => new UploadsService(makeConfig({
      NODE_ENV: 'production', S3_BUCKET: 'private-bucket', MALWARE_SCAN_MODE: 'clamd', CLAMD_HOST: 'clamd',
    }))).toThrow('S3_KMS_KEY_ID is required in production');
  });

  it('allows production startup when private storage, scanner and KMS are configured', () => {
    expect(() => new UploadsService(makeConfig({
      NODE_ENV: 'production', S3_BUCKET: 'private-bucket', MALWARE_SCAN_MODE: 'clamd',
      CLAMD_HOST: 'clamd.internal', S3_KMS_KEY_ID: 'alias/hauspro-uploads',
    }))).not.toThrow();
  });
});
