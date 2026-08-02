import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentRecordEntity, PaymentWebhookLogEntity } from '../../database/entities/index.js';
import { PaymentWebhookLogRepository } from '../../database/repositories/index.js';
import { GroupsModule } from '../groups/groups.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PaymentGatewayModule } from '../payment-gateway/payment-gateway.module.js';
import { WebhooksController } from './webhooks.controller.js';
import { WebhooksService } from './webhooks.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentRecordEntity, PaymentWebhookLogEntity]),
    GroupsModule,
    PaymentGatewayModule,
    NotificationsModule,
  ],
  controllers: [WebhooksController],
  providers: [
    WebhooksService,
    PaymentWebhookLogRepository,
  ],
})
export class WebhooksModule {}
