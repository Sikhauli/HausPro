import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EscrowStatus, JobStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UploadsService } from '../uploads/uploads.service';
import { DeliveryService } from '../delivery/delivery.service';

const MIN_PROOF_PHOTOS = 2;
const MAX_PROOF_PHOTOS = 5;
const MANAGED_UPLOAD_PATH = /^\/uploads\/(?:[0-9a-f-]{36}-)?[0-9a-f-]{36}-[A-Za-z0-9._-]+$/i;

@Injectable()
export class EscrowService {
  constructor(private readonly prisma: PrismaService, private readonly uploads: UploadsService, private readonly delivery: DeliveryService) {}

  async get(userId: string, id: string) {
    const escrow = await this.prisma.escrowTransaction.findUnique({
      where: { id },
      include: { job: true, proofs: true, pro: { select: { id: true, username: true, profile: { select: { fullName: true, avatarUrl: true, verificationStatus: true } } } } },
    });
    if (!escrow) throw new NotFoundException('Escrow not found');
    if (escrow.job.clientId !== userId && escrow.proId !== userId) {
      throw new ForbiddenException('You cannot access this escrow');
    }
    return { ...escrow, proofs: await Promise.all(escrow.proofs.map(async (proof) => ({ ...proof, url: await this.uploads.signedUrl(proof.url) }))) };
  }

  async assertCanUploadProof(proId: string, jobId: string) {
    if (!jobId) throw new BadRequestException('jobId is required');
    const escrow = await this.prisma.escrowTransaction.findUnique({ where: { jobId } });
    if (!escrow) throw new NotFoundException('Funded escrow not found for this job');
    if (escrow.proId !== proId) throw new ForbiddenException('Only the assigned professional can upload proof');
    if (escrow.status !== EscrowStatus.LOCKED) throw new BadRequestException('Escrow is not awaiting proof submission');
  }

  async proof(proId: string, data: { jobId?: string; photo_urls?: unknown }) {
    const jobId = typeof data.jobId === 'string' ? data.jobId.trim() : '';
    if (!jobId) throw new BadRequestException('jobId is required');

    if (!Array.isArray(data.photo_urls) || data.photo_urls.length < MIN_PROOF_PHOTOS || data.photo_urls.length > MAX_PROOF_PHOTOS) {
      throw new BadRequestException(`Provide between ${MIN_PROOF_PHOTOS} and ${MAX_PROOF_PHOTOS} proof photos`);
    }
    const urls = data.photo_urls;
    if (!urls.every((url): url is string => typeof url === 'string' && MANAGED_UPLOAD_PATH.test(url) && url.startsWith(`/uploads/${jobId}-`))) {
      throw new BadRequestException('Proof photos must be uploaded through the authenticated upload endpoint');
    }
    if (new Set(urls).size !== urls.length) {
      throw new BadRequestException('Duplicate proof photos are not allowed');
    }

    const escrow = await this.prisma.escrowTransaction.findUnique({ where: { jobId } });
    if (!escrow) throw new NotFoundException('Funded escrow not found for this job');
    if (escrow.proId !== proId) throw new ForbiddenException('Only the assigned professional can submit proof');
    if (escrow.status !== EscrowStatus.LOCKED) {
      throw new BadRequestException('Escrow is not awaiting proof submission');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      // Conditional update makes concurrent/replayed submissions fail atomically.
      const claimed = await tx.escrowTransaction.updateMany({
        where: { id: escrow.id, status: EscrowStatus.LOCKED },
        data: { status: EscrowStatus.PROOF_SUBMITTED, proofSubmittedAt: new Date() },
      });
      if (claimed.count !== 1) throw new BadRequestException('Proof was already submitted or escrow changed state');

      await tx.proof.createMany({ data: urls.map((url) => ({ escrowId: escrow.id, url })) });
      await tx.job.update({ where: { id: escrow.jobId }, data: { status: JobStatus.AWAITING_CONFIRMATION } });
      await tx.auditEvent.create({ data: { userId: proId, action: 'ESCROW_PROOF_SUBMITTED', resourceType: 'EscrowTransaction', resourceId: escrow.id, metadata: { jobId: escrow.jobId, photoCount: urls.length } } });
      const job = await tx.job.findUniqueOrThrow({ where: { id: escrow.jobId }, select: { clientId: true, title: true } });
      await this.delivery.enqueueNotification(tx, job.clientId, 'PROOF_SUBMITTED', 'Work proof is ready to review', `Your professional submitted completion photos for ${job.title}. Review the evidence before confirming completion.`, { jobId: escrow.jobId, escrowId: escrow.id });
      return tx.escrowTransaction.findUniqueOrThrow({
        where: { id: escrow.id },
        include: { proofs: true },
      });
    });
    return { ...result, proofs: await Promise.all(result.proofs.map(async (proof) => ({ ...proof, url: await this.uploads.signedUrl(proof.url) }))) };
  }

  async confirm(clientId: string, data: { p_escrow_id?: string }) {
    const escrowId = typeof data.p_escrow_id === 'string' ? data.p_escrow_id.trim() : '';
    if (!escrowId) throw new BadRequestException('p_escrow_id is required');

    const escrow = await this.prisma.escrowTransaction.findUnique({
      where: { id: escrowId }, include: { job: true },
    });
    if (!escrow) throw new NotFoundException('Escrow not found');
    if (escrow.job.clientId !== clientId) throw new ForbiddenException('Only the client can confirm completion');
    if (escrow.status !== EscrowStatus.PROOF_SUBMITTED) {
      throw new BadRequestException('Proof must be submitted before confirmation');
    }

    // Confirmation is NOT proof that a payout has occurred. Keep funds in the
    // CONFIRMED state until a real, verified payment-provider payout succeeds.
    const result = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.escrowTransaction.updateMany({
        where: { id: escrow.id, status: EscrowStatus.PROOF_SUBMITTED },
        data: { status: EscrowStatus.CONFIRMED, confirmedAt: new Date() },
      });
      if (claimed.count !== 1) throw new BadRequestException('Escrow changed state; refresh and try again');
      // Preserve the conversation for audit/dispute history. ChatService blocks new messages after completion.
      await tx.job.update({ where: { id: escrow.jobId }, data: { status: JobStatus.COMPLETED } });
      await tx.auditEvent.create({ data: { userId: clientId, action: 'ESCROW_COMPLETION_CONFIRMED', resourceType: 'EscrowTransaction', resourceId: escrow.id, metadata: { jobId: escrow.jobId } } });
      await this.delivery.enqueueNotification(tx, escrow.proId, 'WORK_CONFIRMED', 'Client confirmed completion', 'The client confirmed your work. Payout is pending provider settlement and is not yet marked released.', { jobId: escrow.jobId, escrowId: escrow.id });
      return tx.escrowTransaction.findUniqueOrThrow({ where: { id: escrow.id }, include: { proofs: true } });
    });
    return { ...result, proofs: await Promise.all(result.proofs.map(async (proof) => ({ ...proof, url: await this.uploads.signedUrl(proof.url) }))) };
  }
}
