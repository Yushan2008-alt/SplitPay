import { registerAs } from '@nestjs/config';

export default registerAs('mail', () => ({
  smtpHost: process.env.MAIL_HOST,
  smtpPort: process.env.MAIL_PORT ? parseInt(process.env.MAIL_PORT, 10) : 587,
  smtpUser: process.env.MAIL_USERNAME,
  smtpPass: process.env.MAIL_PASSWORD,
  from: process.env.MAIL_FROM,
  fonnteToken: process.env.FONNTE_TOKEN,
}));
