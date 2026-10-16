import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AuthModule } from '../auth/auth.module';
import { UploadsModule } from '../uploads/uploads.module';
import { PaymentsModule } from '../payments/payments.module';

@Module({  
    imports: [AuthModule, UploadsModule, PaymentsModule],
    controllers:[AdminController],
    providers:[AdminService]
}) 
export class AdminModule {}
