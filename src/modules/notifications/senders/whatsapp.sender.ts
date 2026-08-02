import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  NotificationLogEntity,
  NotificationChannel,
  NotificationStatus,
  NotificationType,
} from '../../../database/entities/index.js';
import { SignedUrlService } from '../../payments/signed-url.service.js';
import { FonnteProvider } from '../providers/fonnte.provider.js';
import {
  buildWAReminder,
  buildWAConfirmed,
  buildWAOverdue,
} from '../templates/message-templates.js';
import type {
  PaymentReminderJob,
  PaymentConfirmedJob,
  OverdueAlertJob,
} from '../queues/notification.queue.js';

@Injectable()
export class WhatsAppSender {
  private readonly logger = new Logger(WhatsAppSender.name);

  constructor(
    private readonly fonnteProvider: FonnteProvider,
    private readonly signedUrlService: SignedUrlService,
    @InjectRepository(NotificationLogEntity)
    private readonly notificationLogRepo: Repository<NotificationLogEntity>,
  ) {}

  // ─── PAYMENT REMINDER ─────────────────────────────────────────────────────

  async handlePaymentReminder(data: PaymentReminderJob): Promise<void> {
    const {
      recordId,
      memberId,
      periodId,
      memberName,
      memberPhone,
      serviceName,
      hostName,
      amountDue,
      dueDate,
      daysUntilDue,
    } = data;

    if (!memberPhone) {
      this.logger.log(
        `No phone for member ${memberId}, skipping WhatsApp reminder`,
      );
      return;
    }

    const confirmUrl =
      this.signedUrlService.generatePaymentConfirmUrl(recordId);

    const message = buildWAReminder({
      memberName,
      serviceName,
      hostName,
      amountDue,
      dueDate,
      daysUntilDue,
      confirmUrl,
    });

    const result = await this.fonnteProvider.sendWhatsApp(memberPhone, message);

    await this.logNotification({
      memberId,
      periodId,
      type: this.mapJobTypeToNotificationType(daysUntilDue),
      channel: NotificationChannel.WHATSAPP,
      status: result.success
        ? NotificationStatus.SENT
        : NotificationStatus.FAILED,
      sentAt: result.success ? new Date() : null,
      metadata: { recordId, messageId: result.messageId, error: result.error },
    });

    if (!result.success) {
      this.logger.error(`WhatsApp send failed: ${result.error}`);
    }
  }

  // ─── PAYMENT CONFIRMED ────────────────────────────────────────────────────

  async handlePaymentConfirmed(data: PaymentConfirmedJob): Promise<void> {
    const {
      recordId,
      memberId,
      periodId,
      hostPhone,
      hostName,
      memberName,
      serviceName,
      amountPaid,
    } = data;

    if (!hostPhone) {
      this.logger.log(`No phone for host, skipping WhatsApp confirmed`);
      return;
    }

    const message = buildWAConfirmed({
      hostName,
      memberName,
      serviceName,
      amountPaid,
    });

    const result = await this.fonnteProvider.sendWhatsApp(hostPhone, message);

    await this.logNotification({
      memberId,
      periodId,
      type: NotificationType.PAYMENT_CONFIRMED,
      channel: NotificationChannel.WHATSAPP,
      status: result.success
        ? NotificationStatus.SENT
        : NotificationStatus.FAILED,
      sentAt: result.success ? new Date() : null,
      metadata: { recordId, messageId: result.messageId, error: result.error },
    });

    if (!result.success) {
      this.logger.error(`WhatsApp send failed: ${result.error}`);
    }
  }

  // ─── OVERDUE ALERT ────────────────────────────────────────────────────────

  async handleOverdueAlert(data: OverdueAlertJob): Promise<void> {
    const {
      recordId,
      memberId,
      periodId,
      memberPhone,
      memberName,
      serviceName,
      hostName,
      amountDue,
      dueDate,
      daysOverdue,
    } = data;

    if (!memberPhone) {
      this.logger.log(
        `No phone for member ${memberId}, skipping WhatsApp overdue`,
      );
      return;
    }

    const confirmUrl =
      this.signedUrlService.generatePaymentConfirmUrl(recordId);

    const message = buildWAOverdue({
      memberName,
      serviceName,
      hostName,
      amountDue,
      dueDate,
      daysOverdue,
      confirmUrl,
    });

    const result = await this.fonnteProvider.sendWhatsApp(memberPhone, message);

    await this.logNotification({
      memberId,
      periodId,
      type: NotificationType.OVERDUE_ALERT,
      channel: NotificationChannel.WHATSAPP,
      status: result.success
        ? NotificationStatus.SENT
        : NotificationStatus.FAILED,
      sentAt: result.success ? new Date() : null,
      metadata: {
        recordId,
        messageId: result.messageId,
        error: result.error,
        daysOverdue,
      },
    });

    if (!result.success) {
      this.logger.error(`WhatsApp send failed: ${result.error}`);
    }
  }

  // ─── HELPERS ──────────────────────────────────────────────────────────────

  private mapJobTypeToNotificationType(daysUntilDue: number): NotificationType {
    if (daysUntilDue === 3) return NotificationType.REMINDER_3D;
    if (daysUntilDue === 1) return NotificationType.REMINDER_1D;
    if (daysUntilDue === 0) return NotificationType.REMINDER_0D;
    return NotificationType.REMINDER_3D;
  }

  private async logNotification(
    params: Partial<NotificationLogEntity> & {
      memberId: string;
      type: NotificationType;
      channel: NotificationChannel;
      status: NotificationStatus;
    },
  ): Promise<void> {
    try {
      await this.notificationLogRepo.save(
        this.notificationLogRepo.create(params),
      );
    } catch (error) {
      this.logger.warn(
        `Failed to log notification: ${(error as Error).message}`,
      );
    }
  }
}
