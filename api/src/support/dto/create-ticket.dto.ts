import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateTicketDto {
  @IsString() @MinLength(5) @MaxLength(120) subject!: string;
  @IsString() @IsIn(['ACCOUNT', 'PAYMENT', 'JOB', 'VERIFICATION', 'SAFETY', 'OTHER']) category!: string;
  @IsString() @MinLength(10) @MaxLength(4000) message!: string;
  // Accepted for older clients but ignored by the service; priority is server-derived.
  @IsOptional() @IsString() @IsIn(['LOW', 'NORMAL', 'HIGH']) priority?: 'LOW' | 'NORMAL' | 'HIGH';
}
