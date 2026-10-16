import { IsEmail, IsOptional, IsString, MinLength, MaxLength, Matches, IsIn } from 'class-validator';
import { Transform } from 'class-transformer';

const PHONE_E164 = /^\+?[0-9]{7,15}$/;
const USERNAME_SAFE = /^[a-zA-Z0-9._-]+$/;

function normalizePhone(value: unknown) {
  if (typeof value !== 'string') return value;
  const raw = value.trim();
  if (!raw) return raw;
  const hasPlus = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '');
  // South Africa is the default country for local national-format numbers.
  if (hasPlus) return `+${digits}`;
  if (digits.startsWith('27') && digits.length === 11) return `+${digits}`;
  if (digits.startsWith('0') && digits.length === 10) return `+27${digits.slice(1)}`;
  return `+${digits}`;
}

export class RegisterDto {
  @IsEmail({}, { message: 'A valid email address is required.' })
  @MaxLength(254)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email!: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters.' })
  @MaxLength(128, { message: 'Password must be at most 128 characters.' })
  @Matches(/[A-Z]/, { message: 'Password must contain an uppercase letter.' })
  @Matches(/[a-z]/, { message: 'Password must contain a lowercase letter.' })
  @Matches(/[0-9]/, { message: 'Password must contain a number.' })
  password!: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE_E164, { message: 'Phone must be a valid E.164-style number.' })
  @Transform(({ value }) => normalizePhone(value))
  phone?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  @Matches(USERNAME_SAFE, { message: 'Username may contain letters, digits, dots, dashes, and underscores only.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  username?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  fullName?: string;

  @IsOptional()
  @IsIn(['ios', 'android', 'web'])
  devicePlatform?: 'ios' | 'android' | 'web';
}