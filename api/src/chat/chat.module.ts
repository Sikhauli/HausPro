import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { AuthModule } from '../auth/auth.module';
import { DeliveryModule } from '../delivery/delivery.module';

@Module({  
    imports: [AuthModule, DeliveryModule],
    controllers: [ChatController], 
    providers: [ChatService], 
    exports: [ChatService] 
})
export class ChatModule {}
