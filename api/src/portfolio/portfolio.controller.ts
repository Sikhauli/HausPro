import { BadRequestException, Body, Controller, Delete, Get, Param, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { Role } from '@prisma/client';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, JwtGuard, Roles, RolesGuard } from '../common/auth';
import { PortfolioService } from './portfolio.service';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

class CreatePortfolioItemDto {
  @IsString() @MinLength(2) @MaxLength(80) title!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}

@Controller('portfolio')
@UseGuards(JwtGuard)
export class PortfolioController {
  constructor(private readonly service: PortfolioService) {}

  @Get('me')
  @Roles(Role.PRO) @UseGuards(RolesGuard)
  mine(@CurrentUser() u: AuthUser) {
    return this.service.mine(u.sub);
  }

  @Post()
  @Roles(Role.PRO) @UseGuards(RolesGuard)
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    fileFilter: (_request, file, callback) => {
      if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
        return callback(new BadRequestException('Only JPEG, PNG and WebP images are allowed'), false);
      }
      callback(null, true);
    },
  }))
  create(@CurrentUser() u: AuthUser, @Body() d: CreatePortfolioItemDto, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('An image file is required');
    return this.service.create(u.sub, d.title, d.description, file);
  }

  @Delete(':id')
  @Roles(Role.PRO) @UseGuards(RolesGuard)
  remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.service.remove(u.sub, id);
  }

  @Get('pro/:proId')
  listForPro(@Param('proId') proId: string) {
    return this.service.listForPro(proId);
  }
}
