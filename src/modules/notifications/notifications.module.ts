import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  NotificationLogEntity,
  PushSubscriptionEntity,
} from '../../database/entities/index.js';
import { PushSubscriptionRepository } from '../../database/repositories/push-subscription.repository.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { NotificationsService } from './notifications.service.js';
import { NodemailerProvider } from './providers/nodemailer.provider.js';
import { VAPIDProvider } from './providers/vapid.provider.js';
import { FonnteProvider } from './providers/fonnte.provider.js';
import { EmailSender } from './senders/email.sender.js';
import { PushSender } from './senders/push.sender.js';
import { WhatsAppSender } from './senders/whatsapp.sender.js';
import { PushSubscriptionController } from './push-subscription.controller.js';
import { PushSubscriptionService } from './push-subscription.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([NotificationLogEntity, PushSubscriptionEntity]),
    forwardRef(() => PaymentsModule), // For SignedUrlService
  ],
  controllers: [PushSubscriptionController],
  providers: [
    NotificationsService,
    PushSubscriptionService,
    NodemailerProvider,
    VAPIDProvider,
    FonnteProvider,
    EmailSender,
    PushSender,
    WhatsAppSender,
    PushSubscriptionRepository,
  ],
  exports: [
    NotificationsService,
    PushSubscriptionService,
    EmailSender,
    PushSender,
    WhatsAppSender,
  ],
})
export class NotificationsModule {}
