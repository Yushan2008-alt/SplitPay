import { Body, Controller, Headers, HttpCode, HttpStatus, Logger, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator.js';
import { GatewayProvider } from '../../database/entities/enums.js';
import { PaymentGatewayFactory } from '../payment-gateway/payment-gateway.factory.js';
import { WebhooksService } from './webhooks.service.js';

@Controller('webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(
    private readonly webhooksService: WebhooksService,
    private readonly gatewayFactory: PaymentGatewayFactory,
  ) {}

  @Post('midtrans')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async handleMidtrans(
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body() body: Record<string, unknown>,
  ) {
    return this.handleGatewayWebhook(
      GatewayProvider.MIDTRANS,
      headers,
      JSON.stringify(body),
    );
  }

  @Post('xendit')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async handleXendit(
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body() body: Record<string, unknown>,
  ) {
    return this.handleGatewayWebhook(
      GatewayProvider.XENDIT,
      headers,
      JSON.stringify(body),
    );
  }

  private async handleGatewayWebhook(
    provider: GatewayProvider,
    headers: Record<string, string | string[] | undefined>,
    rawBody: string,
  ) {
    const gateway = this.gatewayFactory.getGateway({
      paymentProvider: provider,
    } as any);
    const signatureValid = gateway.verifyWebhookSignature(headers, rawBody);
    this.logger.log(`Webhook received from ${provider}: signature_valid=${signatureValid}`);
    const payload = this.safeJson(rawBody);

    const webhookLog = await this.webhooksService.logIncomingWebhook({
      provider,
      eventType: String((payload['transaction_status'] ?? payload['status'] ?? 'unknown') as string),
      payload,
      signatureValid,
      paymentId: String(
        (payload['order_id'] ?? payload['external_id'] ?? '') as string,
      ),
    });

    if (signatureValid) {
      await this.webhooksService.processWebhook({
        provider,
        rawBody,
        webhookLogId: webhookLog.id,
      });
    }

    return { received: true };
  }

  private safeJson(rawBody: string): Record<string, unknown> {
    try {
      return JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return { rawBody };
    }
  }
}
