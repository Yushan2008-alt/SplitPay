import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Public } from '../../common/decorators/public.decorator.js';
import { DailyCheckService } from './daily-check.service.js';

@Controller('cron')
export class DailyCheckController {
  private readonly logger = new Logger(DailyCheckController.name);

  constructor(
    private readonly dailyCheckService: DailyCheckService,
    private readonly config: ConfigService,
  ) {}

  @Post('daily-check')
  @Public()
  @HttpCode(HttpStatus.OK)
  async handleDailyCheckCron(
    @Headers('authorization') authHeader?: string,
    @Headers('x-cron-secret') cronHeader?: string,
  ) {
    const expectedSecret = this.config.get<string>('CRON_SECRET');

    const bearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.substring(7)
      : undefined;

    const providedSecret = bearerToken || cronHeader;

    if (!expectedSecret || providedSecret !== expectedSecret) {
      this.logger.warn('Unauthorized cron invocation attempt');
      throw new UnauthorizedException('Invalid cron secret');
    }

    this.logger.log('Cron endpoint invoked successfully');
    await this.dailyCheckService.handleDailyCheck();
    return { success: true, message: 'Daily check completed' };
  }
}
