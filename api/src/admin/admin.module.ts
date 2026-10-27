import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AuthModule } from '../auth/auth.module';
import { UploadsModule } from '../uploads/uploads.module';
import { PaymentsModule } from '../payments/payments.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminMfaService } from './admin-mfa.service';
import { AdminMfaGuard } from './admin-mfa.guard';

@Module({  
    imports: [AuthModule, UploadsModule, PaymentsModule, PrismaModule],
    controllers:[AdminController],
    providers:[AdminService, AdminMfaService, AdminMfaGuard]
}) 
export class AdminModule {}
