import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { AuthModule } from '../auth/auth.module';
import { DeliveryModule } from '../delivery/delivery.module';

@Module({ 
    imports: [AuthModule, DeliveryModule],
    controllers: [NotificationsController], 
    providers: [NotificationsService], 
    exports: [NotificationsService] 
})
export class NotificationsModule {}
