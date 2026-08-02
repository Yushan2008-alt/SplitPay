import { Test, TestingModule } from '@nestjs/testing';
import { DailyCheckService } from './daily-check.service';
import { PaymentRecordRepository } from '../../database/repositories/payment-record.repository';
import { PaymentPeriodRepository } from '../../database/repositories/payment-period.repository';
import { GroupRepository } from '../../database/repositories/group.repository';
import { GroupMemberRepository } from '../../database/repositories/group-member.repository';
import { BillingCycleService } from '../billing/billing-cycle.service';
import { EmailSender } from '../notifications/senders/email.sender';
import { PushSender } from '../notifications/senders/push.sender';
import { WhatsAppSender } from '../notifications/senders/whatsapp.sender';
import {
  PaymentStatus,
  PeriodStatus,
  NotificationPreference,
} from '../../database/entities';

const baseDate = new Date(2026, 0, 10); // Jan 10, 2026

function buildMockPayment(overrides: Record<string, any> = {}) {
  return {
    id: 'payment-1',
    status: PaymentStatus.PENDING,
    amountDue: '50000',
    amountPaid: null,
    period: {
      id: 'period-1',
      status: PeriodStatus.ACTIVE,
      dueDate: '2026-01-13',
      groupId: 'group-1',
      group: {
        id: 'group-1',
        serviceName: 'Netflix',
        gracePeriodDays: 3,
        host: { id: 'host-1', name: 'Host' },
      },
    },
    member: {
      id: 'member-1',
      notificationPreference: NotificationPreference.EMAIL,
      user: { email: 'test@example.com', name: 'Test User' },
    },
    ...overrides,
  };
}

describe('DailyCheckService', () => {
  let service: DailyCheckService;
  let paymentRepo: jest.Mocked<PaymentRecordRepository>;
  let periodRepo: jest.Mocked<PaymentPeriodRepository>;
  let groupRepo: jest.Mocked<GroupRepository>;
  let billingService: jest.Mocked<BillingCycleService>;
  let emailSender: jest.Mocked<EmailSender>;
  let pushSender: jest.Mocked<PushSender>;
  let redis: any;

  beforeEach(async () => {
    jest.useFakeTimers().setSystemTime(baseDate);

    const mockRedis = {
      get: jest.fn(),
      setex: jest.fn(),
    };

    const createSenderMock = () => ({
      handlePaymentReminder: jest.fn().mockResolvedValue(undefined),
      handleOverdueAlert: jest.fn().mockResolvedValue(undefined),
      handlePaymentConfirmed: jest.fn().mockResolvedValue(undefined),
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DailyCheckService,
        {
          provide: PaymentRecordRepository,
          useValue: {
            findByStatusWithRelations: jest.fn(),
            findByIdWithRelations: jest.fn(),
            findByStatus: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: PaymentPeriodRepository,
          useValue: {
            findCurrentByGroup: jest.fn(),
          },
        },
        {
          provide: GroupRepository,
          useValue: {
            findActive: jest.fn(),
          },
        },
        {
          provide: GroupMemberRepository,
          useValue: {
            findByGroupId: jest.fn(),
          },
        },
        {
          provide: BillingCycleService,
          useValue: {
            generateNextCycle: jest.fn(),
          },
        },
        { provide: EmailSender, useValue: createSenderMock() },
        { provide: PushSender, useValue: createSenderMock() },
        { provide: WhatsAppSender, useValue: createSenderMock() },
        {
          provide: 'REDIS_CLIENT',
          useValue: mockRedis,
        },
      ],
    }).compile();

    service = module.get<DailyCheckService>(DailyCheckService);
    paymentRepo = module.get(PaymentRecordRepository);
    periodRepo = module.get(PaymentPeriodRepository);
    groupRepo = module.get(GroupRepository);
    billingService = module.get(BillingCycleService);
    emailSender = module.get(EmailSender);
    pushSender = module.get(PushSender);
    redis = module.get('REDIS_CLIENT');
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  describe('checkPaymentReminders', () => {
    it('should send T-3 reminder for payment due in 3 days', async () => {
      const mockPayment = buildMockPayment({
        period: { ...buildMockPayment().period, dueDate: '2026-01-13' },
      });

      paymentRepo.findByStatusWithRelations.mockResolvedValue([
        mockPayment,
      ] as any);
      redis.get.mockResolvedValue(null);

      await service.checkPaymentReminders();

      expect(redis.get).toHaveBeenCalledWith('notif:sent:payment-1:T-3');
      expect(emailSender.handlePaymentReminder).toHaveBeenCalledWith(
        expect.objectContaining({
          recordId: 'payment-1',
          daysUntilDue: 3,
        }),
      );
      expect(redis.setex).toHaveBeenCalledWith(
        'notif:sent:payment-1:T-3',
        25 * 60 * 60,
        expect.any(String),
      );
    });

    it('should send T-1 reminder for payment due in 1 day', async () => {
      const mockPayment = buildMockPayment({
        period: { ...buildMockPayment().period, dueDate: '2026-01-11' },
      });

      paymentRepo.findByStatusWithRelations.mockResolvedValue([
        mockPayment,
      ] as any);
      redis.get.mockResolvedValue(null);

      await service.checkPaymentReminders();

      expect(redis.get).toHaveBeenCalledWith('notif:sent:payment-1:T-1');
      expect(emailSender.handlePaymentReminder).toHaveBeenCalledWith(
        expect.objectContaining({ daysUntilDue: 1 }),
      );
    });

    it('should send T-0 reminder for payment due today', async () => {
      const mockPayment = buildMockPayment({
        period: { ...buildMockPayment().period, dueDate: '2026-01-10' },
      });

      paymentRepo.findByStatusWithRelations.mockResolvedValue([
        mockPayment,
      ] as any);
      redis.get.mockResolvedValue(null);

      await service.checkPaymentReminders();

      expect(redis.get).toHaveBeenCalledWith('notif:sent:payment-1:T-0');
      expect(emailSender.handlePaymentReminder).toHaveBeenCalledWith(
        expect.objectContaining({ daysUntilDue: 0 }),
      );
    });

    it('should skip reminder if already sent (deduplication)', async () => {
      const mockPayment = buildMockPayment({
        period: { ...buildMockPayment().period, dueDate: '2026-01-13' },
      });

      paymentRepo.findByStatusWithRelations.mockResolvedValue([
        mockPayment,
      ] as any);
      redis.get.mockResolvedValue('1234567890');

      await service.checkPaymentReminders();

      expect(emailSender.handlePaymentReminder).not.toHaveBeenCalled();
      expect(redis.setex).not.toHaveBeenCalled();
    });

    it('should not send reminder for payment due in 2 days (not T-3, T-1, T-0)', async () => {
      const mockPayment = buildMockPayment({
        period: { ...buildMockPayment().period, dueDate: '2026-01-12' },
      });

      paymentRepo.findByStatusWithRelations.mockResolvedValue([
        mockPayment,
      ] as any);

      await service.checkPaymentReminders();

      expect(redis.get).not.toHaveBeenCalled();
      expect(emailSender.handlePaymentReminder).not.toHaveBeenCalled();
    });

    it('should filter out payments with non-ACTIVE periods', async () => {
      const mockPayment = buildMockPayment({
        period: {
          ...buildMockPayment().period,
          status: PeriodStatus.UPCOMING,
          dueDate: '2026-01-13',
        },
      });

      paymentRepo.findByStatusWithRelations.mockResolvedValue([
        mockPayment,
      ] as any);

      await service.checkPaymentReminders();

      expect(emailSender.handlePaymentReminder).not.toHaveBeenCalled();
    });
  });

  describe('markOverdueAndAlert', () => {
    it('should mark overdue payments and send alerts', async () => {
      const mockPayment = buildMockPayment({
        id: 'payment-1',
        period: {
          ...buildMockPayment().period,
          dueDate: '2026-01-07',
          group: { ...buildMockPayment().period.group, gracePeriodDays: 2 },
        },
      });

      const fullPayment = buildMockPayment({
        id: 'payment-1',
        period: {
          ...buildMockPayment().period,
          dueDate: '2026-01-07',
          group: { ...buildMockPayment().period.group, gracePeriodDays: 2 },
        },
      });

      paymentRepo.findByStatusWithRelations.mockResolvedValue([
        mockPayment,
      ] as any);
      paymentRepo.findByIdWithRelations.mockResolvedValue(fullPayment as any);

      await service.markOverdueAndAlert();

      expect(paymentRepo.findByStatusWithRelations).toHaveBeenCalledWith(
        PaymentStatus.PENDING,
      );
      expect(paymentRepo.update).toHaveBeenCalledWith('payment-1', {
        status: PaymentStatus.EXPIRED,
      });
      expect(emailSender.handleOverdueAlert).toHaveBeenCalledWith(
        expect.objectContaining({
          recordId: 'payment-1',
          daysOverdue: 3,
        }),
      );
    });

    it('should skip payments within grace period', async () => {
      const mockPayment = buildMockPayment({
        period: {
          ...buildMockPayment().period,
          dueDate: '2026-01-10',
          group: { ...buildMockPayment().period.group, gracePeriodDays: 3 },
        },
      });

      paymentRepo.findByStatusWithRelations.mockResolvedValue([
        mockPayment,
      ] as any);

      await service.markOverdueAndAlert();

      expect(paymentRepo.update).not.toHaveBeenCalled();
      expect(emailSender.handleOverdueAlert).not.toHaveBeenCalled();
    });
  });

  describe('generateUpcomingCycles', () => {
    function buildMockGroup(overrides: Record<string, any> = {}) {
      return {
        id: 'group-1',
        dueDay: 15,
        status: 'active',
        ...overrides,
      };
    }

    it('should generate cycle for group with dueDay within 7 days', async () => {
      const mockGroup = buildMockGroup({ dueDay: 15 });
      groupRepo.findActive.mockResolvedValue([mockGroup] as any);
      periodRepo.findCurrentByGroup.mockResolvedValue(null);

      await service.generateUpcomingCycles();

      expect(billingService.generateNextCycle).toHaveBeenCalledWith('group-1');
    });

    it('should not generate cycle for group with active period', async () => {
      const mockGroup = buildMockGroup();
      groupRepo.findActive.mockResolvedValue([mockGroup] as any);
      periodRepo.findCurrentByGroup.mockResolvedValue({
        id: 'period-1',
        status: PeriodStatus.ACTIVE,
      } as any);

      await service.generateUpcomingCycles();

      expect(billingService.generateNextCycle).not.toHaveBeenCalled();
    });
  });

  describe('enqueueByPreference', () => {
    it('should send to email sender when preference is EMAIL', async () => {
      const mockPayment = buildMockPayment({
        period: { ...buildMockPayment().period, dueDate: '2026-01-13' },
      });

      paymentRepo.findByStatusWithRelations.mockResolvedValue([
        mockPayment,
      ] as any);
      redis.get.mockResolvedValue(null);

      await service.checkPaymentReminders();

      expect(emailSender.handlePaymentReminder).toHaveBeenCalledTimes(1);
      expect(pushSender.handlePaymentReminder).not.toHaveBeenCalled();
    });

    it('should send to push sender when preference is PUSH', async () => {
      const mockPayment = buildMockPayment({
        period: { ...buildMockPayment().period, dueDate: '2026-01-13' },
        member: {
          ...buildMockPayment().member,
          notificationPreference: NotificationPreference.PUSH,
        },
      });

      paymentRepo.findByStatusWithRelations.mockResolvedValue([
        mockPayment,
      ] as any);
      redis.get.mockResolvedValue(null);

      await service.checkPaymentReminders();

      expect(pushSender.handlePaymentReminder).toHaveBeenCalledTimes(1);
      expect(emailSender.handlePaymentReminder).not.toHaveBeenCalled();
    });

    it('should send to both senders when preference is BOTH', async () => {
      const mockPayment = buildMockPayment({
        period: { ...buildMockPayment().period, dueDate: '2026-01-13' },
        member: {
          ...buildMockPayment().member,
          notificationPreference: NotificationPreference.BOTH,
        },
      });

      paymentRepo.findByStatusWithRelations.mockResolvedValue([
        mockPayment,
      ] as any);
      redis.get.mockResolvedValue(null);

      await service.checkPaymentReminders();

      expect(emailSender.handlePaymentReminder).toHaveBeenCalledTimes(1);
      expect(pushSender.handlePaymentReminder).toHaveBeenCalledTimes(1);
    });

    it('should fallback to email when preference is NONE but email exists', async () => {
      const mockPayment = buildMockPayment({
        period: { ...buildMockPayment().period, dueDate: '2026-01-13' },
        member: {
          ...buildMockPayment().member,
          notificationPreference: NotificationPreference.NONE,
        },
      });

      paymentRepo.findByStatusWithRelations.mockResolvedValue([
        mockPayment,
      ] as any);
      redis.get.mockResolvedValue(null);

      await service.checkPaymentReminders();

      expect(emailSender.handlePaymentReminder).toHaveBeenCalledTimes(1);
    });
  });
});
