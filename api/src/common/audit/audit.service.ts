import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '@prisma/client';

export type AuditInput = { 
    actorId?: string; 
    action: string; 
    resourceType: string; 
    resourceId?: string; 
    correlationId?: string; 
    ipAddress?: string; 
    userAgent?: string; 
    metadata?: Prisma.InputJsonValue;
};
@Injectable()
export class AuditService { 
    constructor(
        private readonly prisma: PrismaService
    ) {} 
    record(input: AuditInput) {
        return this.prisma.auditEvent.create({ data: input }); 
    } }
