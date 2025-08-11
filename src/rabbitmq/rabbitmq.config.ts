import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class RabbitMQConfig {
  constructor(private configService: ConfigService) {}

  get url(): string {
    return this.configService.get<string>('RABBITMQ_URL');
  }

  get inventoryQueue(): string {
    return this.configService.get<string>('RABBITMQ_INVENTORY_QUEUE');
  }

  get dlqQueue(): string {
    return this.configService.get<string>('RABBITMQ_DLQ');
  }

  get retryQueue(): string {
    return this.configService.get<string>('RABBITMQ_RETRY_QUEUE');
  }

  get maxRetryAttempts(): number {
    return this.configService.get<number>('MAX_RETRY_ATTEMPTS', 3);
  }

  get retryDelayMs(): number {
    return this.configService.get<number>('RETRY_DELAY_MS', 1000);
  }
}
