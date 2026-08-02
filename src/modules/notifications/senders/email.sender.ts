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
import { NodemailerProvider } from '../providers/nodemailer.provider.js';
import {
  buildReminderEmailHtml,
  buildConfirmedEmailHtml,
  buildOverdueAlertHtml,
} from '../templates/email-templates.js';
import type {
  PaymentReminderJob,
  PaymentConfirmedJob,
  OverdueAlertJob,
} from '../queues/notification.queue.js';

@Injectable()
export class EmailSender {
  private readonly logger = new Logger(EmailSender.name);

  constructor(
    private readonly nodemailerProvider: NodemailerProvider,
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
      memberEmail,
      memberName,
      serviceName,
      hostName,
      amountDue,
      dueDate,
      daysUntilDue,
    } = data;

    const confirmUrl =
      this.signedUrlService.generatePaymentConfirmUrl(recordId);

    const html = buildReminderEmailHtml({
      memberName,
      serviceName,
      hostName,
      amountDue,
      dueDate,
      daysUntilDue,
      confirmUrl,
    });

    const subject = `Reminder: Pembayaran ${serviceName} - ${daysUntilDue === 0 ? 'Jatuh Tempo Hari Ini' : daysUntilDue === 1 ? 'Besok' : `${daysUntilDue} Hari Lagi`}`;

    const result = await this.nodemailerProvider.sendEmail({
      to: memberEmail,
      subject,
      html,
    });

    await this.logNotification({
      memberId,
      periodId,
      type: this.mapJobTypeToNotificationType(daysUntilDue),
      channel: NotificationChannel.EMAIL,
      status: result.success
        ? NotificationStatus.SENT
        : NotificationStatus.FAILED,
      sentAt: result.success ? new Date() : null,
      metadata: {
        recordId,
        messageId: result.messageId,
        error: result.error,
        to: memberEmail,
        subject,
      },
    });

    if (!result.success) {
      this.logger.error(`Email send failed: ${result.error}`);
    }
  }

  // ─── PAYMENT CONFIRMED ────────────────────────────────────────────────────

  async handlePaymentConfirmed(data: PaymentConfirmedJob): Promise<void> {
    const {
      recordId,
      memberId,
      periodId,
      hostEmail,
      hostName,
      memberName,
      serviceName,
      amountPaid,
      confirmedAt,
    } = data;

    const html = buildConfirmedEmailHtml({
      hostName,
      memberName,
      serviceName,
      amountPaid,
      confirmedAt,
    });

    const subject = `✓ ${memberName} Sudah Bayar ${serviceName}`;

    const result = await this.nodemailerProvider.sendEmail({
      to: hostEmail,
      subject,
      html,
    });

    await this.logNotification({
      memberId,
      periodId,
      type: NotificationType.PAYMENT_CONFIRMED,
      channel: NotificationChannel.EMAIL,
      status: result.success
        ? NotificationStatus.SENT
        : NotificationStatus.FAILED,
      sentAt: result.success ? new Date() : null,
      metadata: {
        recordId,
        messageId: result.messageId,
        error: result.error,
        to: hostEmail,
        subject,
      },
    });

    if (!result.success) {
      this.logger.error(`Email send failed: ${result.error}`);
    }
  }

  // ─── OVERDUE ALERT ────────────────────────────────────────────────────────

  async handleOverdueAlert(data: OverdueAlertJob): Promise<void> {
    const {
      recordId,
      memberId,
      periodId,
      memberEmail,
      memberName,
      serviceName,
      hostName,
      amountDue,
      dueDate,
      daysOverdue,
    } = data;

    const confirmUrl =
      this.signedUrlService.generatePaymentConfirmUrl(recordId);

    const html = buildOverdueAlertHtml({
      memberName,
      serviceName,
      hostName,
      amountDue,
      dueDate,
      daysOverdue,
      confirmUrl,
    });

    const subject = `⚠️ Pembayaran Terlambat: ${serviceName}`;

    const result = await this.nodemailerProvider.sendEmail({
      to: memberEmail,
      subject,
      html,
    });

    await this.logNotification({
      memberId,
      periodId,
      type: NotificationType.OVERDUE_ALERT,
      channel: NotificationChannel.EMAIL,
      status: result.success
        ? NotificationStatus.SENT
        : NotificationStatus.FAILED,
      sentAt: result.success ? new Date() : null,
      metadata: {
        recordId,
        messageId: result.messageId,
        error: result.error,
        to: memberEmail,
        subject,
        daysOverdue,
      },
    });

    if (!result.success) {
      this.logger.error(`Email send failed: ${result.error}`);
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
