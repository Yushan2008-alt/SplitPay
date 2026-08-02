import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsService } from './notifications.service';
import { EmailSender } from './senders/email.sender';
import { PushSender } from './senders/push.sender';
import { WhatsAppSender } from './senders/whatsapp.sender';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let emailSender: jest.Mocked<EmailSender>;
  let pushSender: jest.Mocked<PushSender>;
  let whatsappSender: jest.Mocked<WhatsAppSender>;

  beforeEach(async () => {
    const mockSender = {
      handlePaymentReminder: jest.fn().mockResolvedValue(undefined),
      handlePaymentConfirmed: jest.fn().mockResolvedValue(undefined),
      handleOverdueAlert: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: EmailSender, useValue: mockSender },
        { provide: PushSender, useValue: mockSender },
        { provide: WhatsAppSender, useValue: mockSender },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
    emailSender = module.get(EmailSender);
    pushSender = module.get(PushSender);
    whatsappSender = module.get(WhatsAppSender);
  });

  describe('sendPaymentReminder', () => {
    const baseParams = {
      recordId: 'record-123',
      memberId: 'member-123',
      groupId: 'group-123',
      periodId: 'period-123',
      dueDate: '2026-07-10',
      amountDue: '50000',
      serviceName: 'Netflix',
      memberName: 'John Doe',
      memberEmail: 'john@example.com',
      hostName: 'Jane Host',
      daysUntilDue: 3,
    };

    it('should call emailSender by default', async () => {
      await service.sendPaymentReminder(baseParams);

      expect(emailSender.handlePaymentReminder).toHaveBeenCalledWith(
        expect.objectContaining({
          recordId: 'record-123',
        }),
      );
    });

    it('should call emailSender when preference is "email"', async () => {
      await service.sendPaymentReminder({
        ...baseParams,
        notificationPreference: 'email',
      });

      expect(emailSender.handlePaymentReminder).toHaveBeenCalled();
    });

    it('should call both emailSender and pushSender when preference is "both"', async () => {
      await service.sendPaymentReminder({
        ...baseParams,
        notificationPreference: 'both',
      });

      expect(emailSender.handlePaymentReminder).toHaveBeenCalled();
      expect(pushSender.handlePaymentReminder).toHaveBeenCalled();
    });

    it('should not call emailSender or pushSender when preference is "none"', async () => {
      await service.sendPaymentReminder({
        ...baseParams,
        notificationPreference: 'none',
      });

      expect(emailSender.handlePaymentReminder).not.toHaveBeenCalled();
      expect(pushSender.handlePaymentReminder).not.toHaveBeenCalled();
    });
  });

  describe('sendPaymentConfirmed', () => {
    const baseParams = {
      recordId: 'record-123',
      memberId: 'member-123',
      groupId: 'group-123',
      periodId: 'period-123',
      amountPaid: '50000',
      serviceName: 'Netflix',
      memberName: 'John Doe',
      hostEmail: 'host@example.com',
      hostName: 'Jane Host',
      confirmedAt: '2026-07-01T10:30:00Z',
    };

    it('should call emailSender and pushSender for payment confirmed', async () => {
      await service.sendPaymentConfirmed(baseParams);

      expect(emailSender.handlePaymentConfirmed).toHaveBeenCalledWith(
        expect.objectContaining({
          recordId: 'record-123',
        }),
      );
      expect(pushSender.handlePaymentConfirmed).toHaveBeenCalled();
    });
  });

  describe('sendOverdueAlert', () => {
    const baseParams = {
      recordId: 'record-123',
      memberId: 'member-123',
      groupId: 'group-123',
      periodId: 'period-123',
      amountDue: '50000',
      serviceName: 'Netflix',
      memberName: 'John Doe',
      memberEmail: 'john@example.com',
      hostName: 'Jane Host',
      dueDate: '2026-06-30',
      daysOverdue: 5,
    };

    it('should call emailSender for overdue alert', async () => {
      await service.sendOverdueAlert(baseParams);

      expect(emailSender.handleOverdueAlert).toHaveBeenCalledWith(
        expect.objectContaining({
          recordId: 'record-123',
          daysOverdue: 5,
        }),
      );
    });
  });

  describe('bulkSendPaymentReminders', () => {
    it('should send multiple reminders successfully', async () => {
      const reminders = [
        {
          recordId: 'rec-1',
          memberId: 'mem-1',
          groupId: 'group-1',
          periodId: 'period-1',
          dueDate: '2026-07-10',
          amountDue: '50000',
          serviceName: 'Netflix',
          memberName: 'User 1',
          memberEmail: 'user1@example.com',
          hostName: 'Host',
          daysUntilDue: 3,
        },
        {
          recordId: 'rec-2',
          memberId: 'mem-2',
          groupId: 'group-1',
          periodId: 'period-1',
          dueDate: '2026-07-10',
          amountDue: '50000',
          serviceName: 'Netflix',
          memberName: 'User 2',
          memberEmail: 'user2@example.com',
          hostName: 'Host',
          daysUntilDue: 3,
        },
      ];

      const result = await service.bulkSendPaymentReminders(reminders);

      expect(result.success).toBe(2);
      expect(result.failed).toBe(0);
      expect(emailSender.handlePaymentReminder).toHaveBeenCalledTimes(2);
    });

    it('should return zero counts for empty array', async () => {
      const result = await service.bulkSendPaymentReminders([]);

      expect(result.success).toBe(0);
      expect(result.failed).toBe(0);
      expect(emailSender.handlePaymentReminder).not.toHaveBeenCalled();
    });
  });
});
