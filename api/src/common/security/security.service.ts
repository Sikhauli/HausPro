import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
@Injectable()
export class SecurityService {
  hashForLog(value: string) { return createHash('sha256').update(value).digest('hex').slice(0, 16); }
  isProduction(nodeEnv?: string) { return nodeEnv === 'production'; }
}
