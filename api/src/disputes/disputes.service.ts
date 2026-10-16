import {BadRequestException,ForbiddenException,Injectable,NotFoundException} from '@nestjs/common';
import {EscrowStatus,JobStatus} from '@prisma/client';
import {PrismaService} from '../prisma/prisma.service';

@Injectable()
export class DisputesService {
  constructor(private prisma: PrismaService) {}

  async open(userId: string, d: any) {
    const e = await this.prisma.escrowTransaction.findUnique({
      where: { jobId: d.job_id },
      include: { job: true },
    });

    if (!e || (e.job.clientId !== userId && e.proId !== userId)) {
      throw new ForbiddenException();
    }

    const eligible: EscrowStatus[] = [EscrowStatus.LOCKED, EscrowStatus.PROOF_SUBMITTED, EscrowStatus.CONFIRMED];
    if (!eligible.includes(e.status)) {
      throw new BadRequestException('A dispute can only be opened while funded escrow is locked, awaiting confirmation, or confirmed but unsettled');
    }
    const existing = await this.prisma.dispute.findFirst({
      where: { jobId: e.jobId, status: { in: ['OPEN', 'UNDER_REVIEW'] } },
    });
    if (existing) throw new BadRequestException('An active dispute already exists for this job');

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.escrowTransaction.updateMany({
        where: { id: e.id, status: { in: eligible } },
        data: { status: EscrowStatus.DISPUTED },
      });
      if (claimed.count !== 1) throw new BadRequestException('Escrow changed state; refresh before opening a dispute');
      await tx.job.update({ where: { id: e.jobId }, data: { status: JobStatus.DISPUTED } });
      const dispute = await tx.dispute.create({
        data: { jobId: e.jobId, openedById: userId, reason: String(d.reason).trim(), priorEscrowStatus: e.status },
      });
      await tx.auditEvent.create({ data: { userId, action: 'ESCROW_DISPUTE_OPENED', resourceType: 'Dispute', resourceId: dispute.id, metadata: { jobId: e.jobId, escrowId: e.id } } });
      return dispute;
    });
  }

  async list(userId:string){
    const opened=await this.prisma.dispute.findMany({where:{openedById:userId},include:{job:true},orderBy:{createdAt:'desc'}});
    const proEscrows=await this.prisma.escrowTransaction.findMany({where:{proId:userId},select:{jobId:true}});
    const ids=proEscrows.map(x=>x.jobId);
    const asPro=ids.length?await this.prisma.dispute.findMany({where:{jobId:{in:ids}},include:{job:true},orderBy:{createdAt:'desc'}}):[];
    return Array.from(new Map([...opened,...asPro].map(x=>[x.id,x])).values());
  }

  async get(userId: string, id: string) {
    const d = await this.prisma.dispute.findUnique({
      where: { id },
      include: { job: true },
    });

    if (!d) throw new NotFoundException();

    // Allow either party to read the dispute, matching `open`.
    if (d.job.clientId !== userId) {
      const escrow = await this.prisma.escrowTransaction.findUnique({
        where: { jobId: d.jobId },
        select: { proId: true },
      });
      if (escrow?.proId !== userId) throw new ForbiddenException();
    }

    return d;
  }
}