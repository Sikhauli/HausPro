import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
@Controller('health')
export class EnterpriseHealthController {
  constructor(private readonly prisma: PrismaService) {}
  @Get('live') live() { return { status: 'ok', service: 'haus-pro-api', timestamp: new Date().toISOString() }; }
  @Get('ready') async ready() { try { await this.prisma.$queryRaw`SELECT 1`; return { status: 'ready', database: 'ok', timestamp: new Date().toISOString() }; } catch { throw new ServiceUnavailableException({ status: 'not_ready', database: 'unavailable' }); } }
}
