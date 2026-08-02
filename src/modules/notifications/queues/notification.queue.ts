// Data interfaces for notification system

// ─── JOB TYPES ────────────────────────────────────────────────────────────

export enum NotificationJobType {
  PAYMENT_REMINDER = 'payment_reminder',
  PAYMENT_CONFIRMED = 'payment_confirmed',
  OVERDUE_ALERT = 'overdue_alert',
  GRACE_EXPIRING = 'grace_expiring',
}

// ─── JOB DATA INTERFACES ──────────────────────────────────────────────────

export interface PaymentReminderJob {
  type: NotificationJobType.PAYMENT_REMINDER;
  recordId: string;
  memberId: string;
  groupId: string;
  periodId: string;
  dueDate: string; // YYYY-MM-DD
  amountDue: string; // Rupiah as string
  serviceName: string;
  memberName: string;
  memberEmail: string;
  memberPhone?: string; // For WhatsApp
  hostName: string;
  daysUntilDue: number; // For urgency text (3, 1, 0)
}

export interface PaymentConfirmedJob {
  type: NotificationJobType.PAYMENT_CONFIRMED;
  recordId: string;
  memberId: string;
  groupId: string;
  periodId: string;
  amountPaid: string;
  serviceName: string;
  memberName: string;
  hostEmail: string;
  hostPhone?: string; // For WhatsApp
  hostName: string;
  confirmedAt: string; // ISO timestamp
}

export interface OverdueAlertJob {
  type: NotificationJobType.OVERDUE_ALERT;
  recordId: string;
  memberId: string;
  groupId: string;
  periodId: string;
  amountDue: string;
  serviceName: string;
  memberName: string;
  memberEmail: string;
  memberPhone?: string; // For WhatsApp
  hostName: string;
  dueDate: string;
  daysOverdue: number;
}

export interface GraceExpiringJob {
  type: NotificationJobType.GRACE_EXPIRING;
  recordId: string;
  memberId: string;
  groupId: string;
  periodId: string;
  amountDue: string;
  serviceName: string;
  memberName: string;
  memberEmail: string;
  hostName: string;
  graceEndDate: string;
  daysRemaining: number;
}

// Union type untuk all job data
export type NotificationJobData =
  | PaymentReminderJob
  | PaymentConfirmedJob
  | OverdueAlertJob
  | GraceExpiringJob;
