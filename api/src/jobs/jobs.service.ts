import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import {Prisma, JobStatus, PaymentStatus, QuoteStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UploadsService } from '../uploads/uploads.service';
import { RedisCacheService } from '../common/cache/redis-cache.service';

const MAX_JOB_IMAGES = 6;

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: UploadsService,
    @Optional() private readonly cache?: RedisCacheService,
  ) {}

  async list(
    userId: string,
    role: Role,
    page = 0,
    pageSize = 20,
    search?: string,
    status?: string,
  ) {

    const normalizedPage = Math.max(0, Math.floor(page));
    const normalizedPageSize = Math.min(
      100,
      Math.max(1, Math.floor(pageSize)),
    );
  
    const normalizedSearch = search?.trim();
    const validStatuses = Object.values(JobStatus) as string[];
  
    const selectedStatus = status && validStatuses.includes(status)
      ? (status as JobStatus)
      : undefined;
  
    const where: Prisma.JobWhereInput = {
      ...(role === Role.CLIENT
        ? { clientId: userId }
        : { status: selectedStatus ?? JobStatus.OPEN }),
  
      ...(role === Role.CLIENT && selectedStatus
        ? { status: selectedStatus }
        : {}),
  
      ...(normalizedSearch
        ? {
            OR: [
              {
                title: {
                  contains: normalizedSearch,
                  mode: 'insensitive',
                },
              },
              {
                description: {
                  contains: normalizedSearch,
                  mode: 'insensitive',
                },
              },
              {
                location: {
                  contains: normalizedSearch,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };
  
    const skip = normalizedPage * normalizedPageSize;
    const cacheKey = this.cache?.enabled
      ? this.cache.key('jobs:list', {
          userId,
          role,
          page: normalizedPage,
          pageSize: normalizedPageSize,
          search: normalizedSearch || '',
          status: selectedStatus || '',
        })
      : undefined;

    if (cacheKey && this.cache) {
      const cached = await this.cache.get<{ items: any[]; page: number; pageSize: number; total: number; hasNextPage: boolean }>(cacheKey);
      if (cached) return cached;
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.job.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: normalizedPageSize,
        // The list needs the total quote count, not every quote row. Load only
        // the signed-in pro's own quote and keep the client list relation-free.
        include: {
          ...(role === Role.PRO ? { quotes: { where: { proId: userId }, take: 1 } } : {}),
          _count: { select: { quotes: true } },
          assets: { orderBy: { createdAt: 'asc' } },
        },
      }),
      this.prisma.job.count({ where }),
    ]);

    const itemsWithSignedAssets = await Promise.all(
      items.map(async (job) => ({
        ...job,
        quote_count: (job as typeof job & { _count?: { quotes: number } })._count?.quotes ?? 0,
        assets: await Promise.all((job.assets || []).map(async (asset) => ({ ...asset, url: await this.uploads.signedUrl(asset.url) }))),
      })),
    );

    const result = {
      items: itemsWithSignedAssets,
      page: normalizedPage,
      pageSize: normalizedPageSize,
      total,
      hasNextPage: skip + items.length < total,
    };

    // Cache writes are deliberately non-blocking so the first request pays no
    // extra Redis round trip. The three-second TTL bounds stale job-state data.
    if (cacheKey && this.cache) void this.cache.set(cacheKey, result, 3);
    return result;
  }

  async get(userId:string,role:Role,id:string){
    const job=await this.prisma.job.findUnique({where:{id},include:{quotes:{where:role===Role.PRO?{proId:userId}:undefined,include:{pro:{select:{id:true,username:true,profile:{select:{fullName:true,avatarUrl:true,verificationStatus:true}}}}},orderBy:{amountCents:'asc'}},assets:{orderBy:{createdAt:'asc'}},escrow:{include:{proofs:true}},paymentIntent:{select:{id:true,status:true,amountCents:true,currency:true,createdAt:true,updatedAt:true}}}});
    if(!job)throw new NotFoundException('Job not found');
    if(role===Role.CLIENT&&job.clientId!==userId)throw new ForbiddenException();
    if(role===Role.PRO && !([JobStatus.OPEN, JobStatus.QUOTING] as JobStatus[]).includes(job.status)) {
      const ownQuote=job.quotes.some(q=>q.proId===userId && q.status===QuoteStatus.ACCEPTED);
      if(!ownQuote) throw new ForbiddenException();
    }
    const proHasAcceptedQuote = role === Role.PRO && job.quotes.some(q => q.proId === userId && q.status === QuoteStatus.ACCEPTED);
    if (role === Role.PRO && !proHasAcceptedQuote) {
      job.escrow = null;
      job.paymentIntent = null;
    }
    if (job.escrow && (role !== Role.PRO || proHasAcceptedQuote)) {
      job.escrow.proofs = await Promise.all(job.escrow.proofs.map(async (proof) => ({ ...proof, url: await this.uploads.signedUrl(proof.url) })));
    }
    job.assets = await Promise.all((job.assets || []).map(async (asset) => ({ ...asset, url: await this.uploads.signedUrl(asset.url) })));
    return job;
  }

  /** Attach a work photo to a client-owned job (max 6, only while it can still be quoted on). */
  async addImage(clientId: string, jobId: string, file: Express.Multer.File) {
    const job = await this.prisma.job.findUnique({ where: { id: jobId }, include: { assets: { select: { id: true } } } });
    if (!job) throw new NotFoundException('Job not found');
    if (job.clientId !== clientId) throw new ForbiddenException('Only the job owner can attach images');
    if (job.status !== JobStatus.OPEN && job.status !== JobStatus.QUOTING) {
      throw new ConflictException('Images can only be added while the job is open for quotes');
    }
    if (job.assets.length >= MAX_JOB_IMAGES) {
      throw new ConflictException(`A job can have at most ${MAX_JOB_IMAGES} images`);
    }
    const url = await this.uploads.save(file, jobId);
    let asset;
    try {
      asset = await this.prisma.jobAsset.create({ data: { jobId, url } });
    } catch (error) {
      try {
        await this.uploads.deleteManagedUpload(url);
      } catch (cleanupError) {
        const errorType = cleanupError instanceof Error ? cleanupError.name : 'UnknownCleanupError';
        this.logger.error('job.image_cleanup_failed errorType=' + errorType);
      }
      throw error;
    }
    return { ...asset, url: await this.uploads.signedUrl(asset.url) };
  }

  async create(userId: string, data: any) {
    const {
      clientGeneratedUuid,
      title,
      description,
      location,
      amountCents,
    } = data;
  
    // Prevent duplicate jobs when the client retries the request.
    if (clientGeneratedUuid) {
      const existingJob = await this.prisma.job.findFirst({
        where: {
          clientId: userId,
          clientGeneratedUuid,
        },
        include: {
          quotes: true,
        },
      });
  
      if (existingJob) {
        return existingJob;
      }
    }
  
    try {
      return await this.prisma.job.create({
        data: {
          clientId: userId,
          title: title.trim(),
          description: description.trim(),
          location: location?.trim() || null,
          amountCents:
            amountCents == null ? null : Number(amountCents),
          clientGeneratedUuid: clientGeneratedUuid ?? null,
        },
        include: {
          quotes: true,
        },
      });
    } catch (error: any) {
      // The database unique constraint is the final concurrency guard. If another
      // request inserted the same client-generated key after our initial lookup,
      // return that canonical job rather than turning a safe retry into a 500.
      if (clientGeneratedUuid && error?.code === 'P2002') {
        const existingJob = await this.prisma.job.findFirst({
          where: { clientId: userId, clientGeneratedUuid },
          include: { quotes: true },
        });
        if (existingJob) return existingJob;
      }
      throw error;
    }
  }

  async quote(proId: string, d: any) {
    const job = await this.prisma.job.findUnique({ where: { id: d.jobId } });
    if (!job || job.status !== JobStatus.OPEN) throw new BadRequestException('Job is not open');
    if (job.clientId === proId) throw new BadRequestException('Client cannot quote own job');
  
    // Verified clients may only receive quotes from verified professionals.
    const clientVerification = await this.prisma.verification.findUnique({
      where: { userId: job.clientId },
      select: { status: true },
    });
  
    if (clientVerification?.status === 'VERIFIED') {
      const proVerification = await this.prisma.verification.findUnique({
        where: { userId: proId },
        select: { status: true },
      });
      if (proVerification?.status !== 'VERIFIED') {
        throw new ForbiddenException(
          'Only verified professionals can submit quotes for verified clients',
        );
      }
    }
  
    const amountCents = Number(d.amountCents);
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
      throw new BadRequestException('Quote amount must be a positive integer in minor currency units');
    }
  
    const currency = String(d.currency || 'ZAR').toUpperCase();
    if (currency !== 'ZAR') {
      throw new BadRequestException('Only ZAR quotes are currently supported by checkout and payouts');
    }
  
    const message = typeof d.message === 'string' ? d.message.trim() : '';
    if (message.length > 2000) {
      throw new BadRequestException('Quote message must be 2000 characters or fewer');
    }
  
    const estimatedHoursRaw = d.estimatedHours == null ? null : Number(d.estimatedHours);
    if (estimatedHoursRaw != null && (!Number.isSafeInteger(estimatedHoursRaw) || estimatedHoursRaw < 1 || estimatedHoursRaw > 1000)) {
      throw new BadRequestException('Time estimate must be a whole number of hours between 1 and 1000');
    }
  
    // A submitted quote is a price offer the client may already have seen. Never
    // mutate it in place; a professional must withdraw/replace through an explicit flow.
    const existing = await this.prisma.quote.findUnique({
      where: { jobId_proId: { jobId: d.jobId, proId } },
    });
    if (existing) {
      if (existing.status !== QuoteStatus.SUBMITTED) throw new ConflictException('This quote can no longer be changed');
      if (existing.amountCents !== amountCents || existing.currency !== currency || (existing.message || '') !== message || (existing.estimatedHours ?? null) !== estimatedHoursRaw) {
        throw new ConflictException('A submitted quote cannot be repriced or edited. Contact the client or withdraw and submit a new quote if the workflow allows it.');
      }
      return existing;
    }
    try {
      // SERIALIZABLE makes the count+insert a single concurrency-safe decision.
      // PostgreSQL may abort one contender with P2034; surface a retryable conflict.
      return await this.prisma.$transaction(async (tx) => {
        const lockedJob = await tx.job.findUnique({ where: { id: d.jobId }, select: { id: true, status: true } });
        if (!lockedJob || lockedJob.status !== JobStatus.OPEN) throw new ConflictException('Job is no longer open for quotes');
        const submittedCount = await tx.quote.count({
          where: { jobId: d.jobId, status: { in: [QuoteStatus.SUBMITTED, QuoteStatus.ACCEPTED] } },
        });
        if (submittedCount >= 3) throw new ConflictException('This job has reached its quote limit');
        return tx.quote.create({ data: { jobId: d.jobId, proId, amountCents, currency, estimatedHours: estimatedHoursRaw, message: message || null } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5000, timeout: 10000 });
    } catch (error: any) {
      if (error?.code === 'P2034' || error?.code === 'P2002') throw new ConflictException('Quote limit or quote state changed concurrently. Refresh and retry.');
      throw error;
    }
  }

  async cancel(clientId: string, jobId: string, reason?: string) {
    const job = await this.prisma.job.findUnique({ where: { id: jobId }, include: { paymentIntent: true, escrow: true } });
    if (!job) throw new NotFoundException('Job not found');
    if (job.clientId !== clientId) throw new ForbiddenException('Only the job owner can cancel this job');
    if (job.status === JobStatus.CANCELLED) return this.prisma.job.findUniqueOrThrow({ where: { id: jobId } });
    if (!([JobStatus.OPEN, JobStatus.ACCEPTED] as JobStatus[]).includes(job.status)) {
      throw new ConflictException('Only open or accepted jobs can be cancelled');
    }
    const BLOCKING_PAYMENT_STATUSES = new Set<PaymentStatus>([
      PaymentStatus.PROCESSING,
      PaymentStatus.PAID,
    ]);
    
    if (
      job.escrow ||
      (job.paymentIntent &&
        BLOCKING_PAYMENT_STATUSES.has(job.paymentIntent.status))
    ) {
      throw new ConflictException(
        'Payment has started or escrow exists. Use the payment status or dispute workflow; cancellation cannot bypass refund controls.',
      );
    }
    const safeReason = (reason?.trim() || 'Cancelled by client').slice(0, 500);
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.job.updateMany({
        where: { id: jobId, clientId, status: { in: [JobStatus.OPEN, JobStatus.ACCEPTED] } },
        data: { status: JobStatus.CANCELLED },
      });
      if (claimed.count !== 1) throw new ConflictException('Job state changed; refresh before cancelling');
      if (job.paymentIntent) {
        await tx.paymentIntent.updateMany({
          where: { id: job.paymentIntent.id, status: { in: ['CREATED', 'FAILED', 'CANCELLED'] } },
          data: { status: 'CANCELLED', checkoutUrl: null },
        });
      }
      await tx.quote.updateMany({ where: { jobId, status: { in: [QuoteStatus.SUBMITTED, QuoteStatus.ACCEPTED] } }, data: { status: QuoteStatus.REJECTED } });
      await tx.auditEvent.create({ data: { userId: clientId, action: 'JOB_CANCELLED', resourceType: 'Job', resourceId: jobId, metadata: { reason: safeReason } } });
      return tx.job.findUniqueOrThrow({ where: { id: jobId } });
    });
  }

  async quotes(userId:string,role:Role,id:string){await this.get(userId,role,id);return this.prisma.quote.findMany({where:{jobId:id,...(role===Role.PRO?{proId:userId}:{})},orderBy:{amountCents:'asc'},include:{pro:{select:{id:true,username:true,profile:{select:{fullName:true,avatarUrl:true,verificationStatus:true}}}}}})}

  async accept(clientId:string,d:any){
    const job=await this.prisma.job.findUnique({where:{id:d.p_job_id},include:{quotes:true}});
    if(!job||job.clientId!==clientId)throw new ForbiddenException();
    const q=job.quotes.find(x=>x.id===d.p_quote_id);
    if(!q)throw new NotFoundException('Quote not found');
    if (!Number.isSafeInteger(d.expectedAmountCents) || q.amountCents !== d.expectedAmountCents) {
      throw new ConflictException('The quote price changed. Refresh the quote before accepting it.');
    }
    // Idempotent retry: the same quote can be re-accepted after a lost response.
    if (job.status === JobStatus.ACCEPTED && q.status === QuoteStatus.ACCEPTED) {
      return { job, quote: q };
    }
    if(job.status!==JobStatus.OPEN)throw new ConflictException('Job is no longer open');
    if(q.status!==QuoteStatus.SUBMITTED)throw new ConflictException('Quote is no longer available');
    return this.prisma.$transaction(async tx=>{
      // Claim the transition first; only one concurrent acceptance can win.
      const claimed = await tx.job.updateMany({ where: { id: job.id, clientId, status: JobStatus.OPEN }, data: { status: JobStatus.ACCEPTED } });
      if (claimed.count !== 1) throw new ConflictException('Job was updated by another request; refresh and retry');
      const accepted=await tx.quote.update({where:{id:q.id},data:{status:QuoteStatus.ACCEPTED}});
      await tx.quote.updateMany({where:{jobId:job.id,id:{not:q.id},status:QuoteStatus.SUBMITTED},data:{status:QuoteStatus.REJECTED}});
      const updated=await tx.job.findUniqueOrThrow({where:{id:job.id}});
      await tx.auditEvent.create({ data: { userId: clientId, action: 'QUOTE_ACCEPTED', resourceType: 'Job', resourceId: job.id, metadata: { quoteId: q.id, proId: q.proId, amountCents: q.amountCents, currency: q.currency } } });
      await tx.auditEvent.create({ data: { userId: q.proId, action: 'QUOTE_ACCEPTED', resourceType: 'Job', resourceId: job.id, metadata: { quoteId: q.id, amountCents: q.amountCents, currency: q.currency } } });
      return {job:updated,quote:accepted};
    });
  }
}
