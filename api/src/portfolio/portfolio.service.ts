import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UploadsService } from '../uploads/uploads.service';

const MAX_PORTFOLIO_ITEMS = 24;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

@Injectable()
export class PortfolioService {
  private readonly logger = new Logger(PortfolioService.name);

  constructor(private readonly prisma: PrismaService, private readonly uploads: UploadsService) {}

  /** A pro's own portfolio, with fresh signed URLs. */
  async mine(proId: string) {
    return this.listForPro(proId);
  }

  /** Any authenticated user may view a pro's portfolio (used from quotes and profiles). */
  async listForPro(proId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: proId }, select: { id: true, role: true, username: true, profile: { select: { fullName: true, avatarUrl: true } } } });
    if (!user || user.role !== Role.PRO) throw new NotFoundException('Professional not found');
    const items = await this.prisma.portfolioItem.findMany({ where: { proId }, orderBy: { createdAt: 'desc' } });
    return {
      pro: { id: user.id, username: user.username, fullName: user.profile?.fullName ?? null, avatarUrl: user.profile?.avatarUrl ?? null },
      items: await Promise.all(items.map(async (item) => ({ ...item, imageUrl: await this.uploads.signedUrl(item.imageUrl) }))),
    };
  }

  async create(proId: string, title: string, description: string | undefined, file: Express.Multer.File) {
    const titleTrimmed = (title || '').trim();
    if (titleTrimmed.length < 2 || titleTrimmed.length > 80) throw new BadRequestException('Title must be 2-80 characters');
    const descriptionTrimmed = (description || '').trim();
    if (descriptionTrimmed.length > 500) throw new BadRequestException('Description must be 500 characters or fewer');
    if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) throw new BadRequestException('Only JPEG, PNG and WebP images are allowed');
    if (!this.uploads.hasValidImageSignature(file.buffer, file.mimetype)) throw new BadRequestException('The uploaded file contents do not match a supported image type');

    const count = await this.prisma.portfolioItem.count({ where: { proId } });
    if (count >= MAX_PORTFOLIO_ITEMS) throw new BadRequestException(`Portfolio is limited to ${MAX_PORTFOLIO_ITEMS} items`);

    const url = await this.uploads.save(file, proId);
    let item;
    try {
      item = await this.prisma.portfolioItem.create({
        data: { proId, title: titleTrimmed, description: descriptionTrimmed || null, imageUrl: url },
      });
    } catch (error) {
      try {
        await this.uploads.deleteManagedUpload(url);
      } catch (cleanupError) {
        const errorType = cleanupError instanceof Error ? cleanupError.name : 'UnknownCleanupError';
        this.logger.error('portfolio.image_cleanup_failed errorType=' + errorType);
      }
      throw error;
    }
    return { ...item, imageUrl: await this.uploads.signedUrl(item.imageUrl) };
  }

  async remove(proId: string, id: string) {
    const item = await this.prisma.portfolioItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Portfolio item not found');
    if (item.proId !== proId) throw new ForbiddenException('Only the owner can remove portfolio items');
    await this.prisma.portfolioItem.delete({ where: { id } });
    try {
      await this.uploads.deleteManagedUpload(item.imageUrl);
    } catch (error) {
      const errorType = error instanceof Error ? error.name : 'UnknownCleanupError';
      this.logger.error('portfolio.deleted_image_cleanup_failed errorType=' + errorType);
    }
    return { removed: true };
  }
}
