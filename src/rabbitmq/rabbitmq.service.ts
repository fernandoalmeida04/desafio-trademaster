import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { connect, Connection, Channel, ConsumeMessage } from 'amqplib';
import { RabbitMQConfig } from './rabbitmq.config';

/**
 * Service para gerenciar conexão com RabbitMQ
 * 
 * Usei o padrão Singleton aqui porque faz sentido ter uma única conexão
 * com RabbitMQ pra toda aplicação. Conexão é cara, então melhor reutilizar.
 */

@Injectable()
export class RabbitMQService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMQService.name);
  private connection: Connection;
  private channel: Channel;
  private isConnected = false;

  constructor(private readonly config: RabbitMQConfig) {}

  async onModuleInit() {
    await this.connect();
    await this.setupQueues();
  }

  async onModuleDestroy() {
    await this.disconnect();
  }

  private async connect(): Promise<void> {
    try {
      this.connection = await connect(this.config.url);
      this.channel = await this.connection.createChannel();
      this.isConnected = true;

      this.connection.on('error', (err) => {
        this.logger.error('RabbitMQ connection error:', err);
        this.isConnected = false;
      });

      this.connection.on('close', () => {
        this.logger.warn('RabbitMQ connection closed');
        this.isConnected = false;
      });

      this.logger.log('Connected to RabbitMQ');
    } catch (error) {
      this.logger.error('Failed to connect to RabbitMQ:', error);
      throw error;
    }
  }

  private async setupQueues(): Promise<void> {
    // Fila principal de inventário
    await this.channel.assertQueue(this.config.inventoryQueue, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': '',
        'x-dead-letter-routing-key': this.config.dlqQueue,
      },
    });

    // Dead Letter Queue (DLQ)
    await this.channel.assertQueue(this.config.dlqQueue, {
      durable: true,
    });

    // Fila de retry com TTL
    await this.channel.assertQueue(this.config.retryQueue, {
      durable: true,
      arguments: {
        'x-message-ttl': this.config.retryDelayMs,
        'x-dead-letter-exchange': '',
        'x-dead-letter-routing-key': this.config.inventoryQueue,
      },
    });

    this.logger.log('RabbitMQ queues setup completed');
  }

  async publishToQueue(queue: string, message: any): Promise<boolean> {
    if (!this.isConnected) {
      throw new Error('RabbitMQ is not connected');
    }

    try {
      const messageBuffer = Buffer.from(JSON.stringify(message));
      const result = this.channel.sendToQueue(queue, messageBuffer, {
        persistent: true,
        timestamp: Date.now(),
      });

      this.logger.debug(`Message published to queue ${queue}`);
      return result;
    } catch (error) {
      this.logger.error(`Failed to publish message to queue ${queue}:`, error);
      throw error;
    }
  }

  async publishInventoryEvent(event: any): Promise<boolean> {
    return this.publishToQueue(this.config.inventoryQueue, event);
  }

  async publishToRetryQueue(event: any): Promise<boolean> {
    return this.publishToQueue(this.config.retryQueue, event);
  }

  async publishToDLQ(event: any): Promise<boolean> {
    return this.publishToQueue(this.config.dlqQueue, event);
  }

  async consumeFromQueue(
    queue: string,
    callback: (message: any, originalMessage: ConsumeMessage) => Promise<void>,
  ): Promise<void> {
    if (!this.isConnected) {
      throw new Error('RabbitMQ is not connected');
    }

    await this.channel.consume(
      queue,
      async (msg: ConsumeMessage | null) => {
        if (msg) {
          try {
            const content = JSON.parse(msg.content.toString());
            await callback(content, msg);
            this.channel.ack(msg);
          } catch (error) {
            this.logger.error(`Error processing message from ${queue}:`, error);
            this.channel.nack(msg, false, false); // Enviar para DLQ
          }
        }
      },
      { noAck: false },
    );

    this.logger.log(`Started consuming from queue: ${queue}`);
  }

  async consumeInventoryEvents(
    callback: (message: any, originalMessage: ConsumeMessage) => Promise<void>,
  ): Promise<void> {
    return this.consumeFromQueue(this.config.inventoryQueue, callback);
  }

  private async disconnect(): Promise<void> {
    if (this.channel) {
      await this.channel.close();
    }
    if (this.connection) {
      await this.connection.close();
    }
    this.isConnected = false;
    this.logger.log('Disconnected from RabbitMQ');
  }

  getConnectionStatus(): boolean {
    return this.isConnected;
  }
}
