import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';

@Injectable()
export class NodemailerProvider {
  private readonly logger = new Logger(NodemailerProvider.name);
  private readonly transporter: Transporter | null = null;
  private readonly from: string;

  constructor(config: ConfigService) {
    const host = config.get<string>('mail.smtpHost');
    const port = config.get<number>('mail.smtpPort') ?? 587;
    const user = config.get<string>('mail.smtpUser');
    const pass = config.get<string>('mail.smtpPass');
    this.from = config.get<string>('mail.from') ?? 'noreply@splitpay.id';

    if (host && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
    } else {
      this.logger.warn(
        'SMTP credentials not fully configured — emails will be logged but not sent',
      );
    }
  }

  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    return `${local[0]}***@${domain}`;
  }

  async sendEmail(params: {
    to: string;
    subject: string;
    html: string;
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const { to, subject, html } = params;

    if (!this.transporter) {
      this.logger.log(
        `[DEV MODE] Email to ${this.maskEmail(to)}: ${subject}\n(Configure MAIL_HOST, MAIL_USERNAME, MAIL_PASSWORD to send)`,
      );
      return { success: true, messageId: 'dev-mode-no-send' };
    }

    try {
      const info = await this.transporter.sendMail({
        from: this.from,
        to,
        subject,
        html,
      });

      this.logger.log(
        `Email sent successfully to ${this.maskEmail(to)}: ${info.messageId}`,
      );
      return { success: true, messageId: info.messageId };
    } catch (err) {
      const errorMessage = (err as Error).message;
      this.logger.error(
        `Email send failed for ${this.maskEmail(to)}: ${errorMessage}`,
        err,
      );
      return { success: false, error: errorMessage };
    }
  }

  isConfigured(): boolean {
    return this.transporter !== null;
  }
}
