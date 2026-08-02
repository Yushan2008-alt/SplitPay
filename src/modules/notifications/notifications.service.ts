import { Injectable, Logger } from '@nestjs/common';
import { EmailSender } from './senders/email.sender.js';
import { PushSender } from './senders/push.sender.js';
import { WhatsAppSender } from './senders/whatsapp.sender.js';
import {
  NotificationJobType,
  type PaymentReminderJob,
  type PaymentConfirmedJob,
  type OverdueAlertJob,
} from './queues/notification.queue.js';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly emailSender: EmailSender,
    private readonly pushSender: PushSender,
    private readonly whatsappSender: WhatsAppSender,
  ) {}

  // ─── PAYMENT REMINDER ─────────────────────────────────────────────────────

  async sendPaymentReminder(params: {
    recordId: string;
    memberId: string;
    groupId: string;
    periodId: string;
    dueDate: string;
    amountDue: string;
    serviceName: string;
    memberName: string;
    memberEmail: string;
    memberPhone?: string;
    hostName: string;
    daysUntilDue: number;
    notificationPreference?: 'email' | 'push' | 'both' | 'none';
  }): Promise<void> {
    const {
      notificationPreference = 'email',
      memberPhone,
      ...jobData
    } = params;

    const job: PaymentReminderJob = {
      type: NotificationJobType.PAYMENT_REMINDER,
      ...jobData,
      memberPhone: memberPhone ?? '',
    };

    const wantsPush =
      notificationPreference === 'push' || notificationPreference === 'both';
    const wantsEmail =
      notificationPreference === 'email' || notificationPreference === 'both';

    const promises: Promise<void>[] = [];

    if (wantsEmail) {
      promises.push(this.emailSender.handlePaymentReminder(job));
    }

    if (wantsPush) {
      promises.push(this.pushSender.handlePaymentReminder(job));
    }

    if (memberPhone) {
      promises.push(this.whatsappSender.handlePaymentReminder(job));
    }

    await Promise.allSettled(promises);
    this.logger.log(`Sent payment reminder for record ${params.recordId}`);
  }

  // ─── PAYMENT CONFIRMED ────────────────────────────────────────────────────

  async sendPaymentConfirmed(params: {
    recordId: string;
    memberId: string;
    groupId: string;
    periodId: string;
    amountPaid: string;
    serviceName: string;
    memberName: string;
    hostEmail: string;
    hostPhone?: string;
    hostName: string;
    confirmedAt: string;
  }): Promise<void> {
    const { hostPhone, ...jobData } = params;

    const job: PaymentConfirmedJob = {
      type: NotificationJobType.PAYMENT_CONFIRMED,
      ...jobData,
      hostPhone: hostPhone ?? '',
    };

    const promises: Promise<void>[] = [
      this.emailSender.handlePaymentConfirmed(job),
      this.pushSender.handlePaymentConfirmed(job),
    ];

    if (hostPhone) {
      promises.push(this.whatsappSender.handlePaymentConfirmed(job));
    }

    await Promise.allSettled(promises);
    this.logger.log(
      `Sent payment confirmed notification for record ${params.recordId}`,
    );
  }

  // ─── OVERDUE ALERT ────────────────────────────────────────────────────────

  async sendOverdueAlert(params: {
    recordId: string;
    memberId: string;
    groupId: string;
    periodId: string;
    amountDue: string;
    serviceName: string;
    memberName: string;
    memberEmail: string;
    memberPhone?: string;
    hostName: string;
    dueDate: string;
    daysOverdue: number;
    notificationPreference?: 'email' | 'push' | 'both' | 'none';
  }): Promise<void> {
    const {
      notificationPreference = 'email',
      memberPhone,
      ...jobData
    } = params;

    const job: OverdueAlertJob = {
      type: NotificationJobType.OVERDUE_ALERT,
      ...jobData,
      memberPhone: memberPhone ?? '',
    };

    const wantsPush =
      notificationPreference === 'push' || notificationPreference === 'both';
    const wantsEmail =
      notificationPreference === 'email' || notificationPreference === 'both';

    const promises: Promise<void>[] = [];

    if (wantsEmail) {
      promises.push(this.emailSender.handleOverdueAlert(job));
    }

    if (wantsPush) {
      promises.push(this.pushSender.handleOverdueAlert(job));
    }

    if (memberPhone) {
      promises.push(this.whatsappSender.handleOverdueAlert(job));
    }

    await Promise.allSettled(promises);
    this.logger.log(`Sent overdue alert for record ${params.recordId}`);
  }

  // ─── BULK OPERATIONS ──────────────────────────────────────────────────────

  async bulkSendPaymentReminders(
    reminders: Parameters<typeof this.sendPaymentReminder>[0][],
  ): Promise<{ success: number; failed: number }> {
    let success = 0;
    let failed = 0;

    for (const reminder of reminders) {
      try {
        await this.sendPaymentReminder(reminder);
        success++;
      } catch (error) {
        failed++;
        this.logger.error(
          `Failed to send reminder for record ${reminder.recordId}: ${(error as Error).message}`,
        );
      }
    }

    this.logger.log(
      `Bulk send reminders: ${success} success, ${failed} failed`,
    );
    return { success, failed };
  }
}
