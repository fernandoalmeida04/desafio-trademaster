import { Injectable, Logger, OnModuleInit, Inject, forwardRef } from '@nestjs/common';
import { RabbitMQService } from '../rabbitmq/rabbitmq.service';
import { EventsService } from './events.service';
import { EventProcessorService } from './event-processor.service';
import { BatchProcessingService } from '../batch-processing/batch-processing.service';
import { InventoryEvent } from './entities/inventory-event.entity';

/**
 * Consumer que escuta eventos do RabbitMQ
 * 
 * Implementa Observer pattern - fica "observando" a fila e quando chega evento,
 * processa. Isso desacopla quem produz evento de quem consome.
 */

@Injectable()
export class EventConsumerService implements OnModuleInit {
  private readonly logger = new Logger(EventConsumerService.name);

  constructor(
    private readonly rabbitMQService: RabbitMQService,
    private readonly eventsService: EventsService,
    private readonly eventProcessorService: EventProcessorService,
    @Inject(forwardRef(() => BatchProcessingService))
    private readonly batchProcessingService: BatchProcessingService,
  ) {}

  async onModuleInit() {
    await this.startConsuming();
  }

  private async startConsuming(): Promise<void> {
    this.logger.log('Starting to consume inventory events...');

    await this.rabbitMQService.consumeInventoryEvents(async (message, originalMessage) => {
      await this.handleInventoryEvent(message);
    });

    this.logger.log('Event consumer started successfully');
  }

  private async handleInventoryEvent(message: any): Promise<void> {
    try {
      this.logger.debug(`Received event: ${JSON.stringify(message)}`);

      // Criar registro do evento no banco de dados
      const event = await this.eventsService.createEvent(message);

      // Adicionar ao lote para processamento
      await this.batchProcessingService.addEventToBatch(event);

      this.logger.log(`Event ${event.id} added to batch processing queue`);
    } catch (error) {
      this.logger.error('Error handling inventory event:', error);
      
      // Em caso de erros críticos, podemos querer enviar para a DLQ
      if (this.shouldSendToDLQ(error)) {
        await this.rabbitMQService.publishToDLQ({
          ...message,
          error: error.message,
          timestamp: new Date().toISOString(),
        });
      }
      
      throw error; // Re-lançar para acionar o mecanismo de retry do RabbitMQ
    }
  }

  private shouldSendToDLQ(error: any): boolean {
    // Definir condições onde eventos devem ir para DLQ ao invés de retry
    const nonRetryableErrors = [
      'Product not found',
      'Invalid event format',
      'Schema validation error',
    ];

    return nonRetryableErrors.some(errorType => 
      error.message?.includes(errorType)
    );
  }

  async processEvent(event: InventoryEvent): Promise<void> {
    try {
      await this.eventsService.markEventAsProcessing(event.id);
      await this.eventProcessorService.processEvent(event);
      await this.eventsService.markEventAsCompleted(event.id);
      
      this.logger.log(`Successfully processed event ${event.id}`);
    } catch (error) {
      this.logger.error(`Failed to process event ${event.id}:`, error);
      
      await this.eventsService.markEventAsFailed(event.id, error.message);
      
      // Verificar se o evento pode ser reprocessado
      if (event.canRetry()) {
        await this.eventsService.incrementRetryCount(event.id);
        await this.rabbitMQService.publishToRetryQueue({
          ...event,
          retryCount: event.retryCount + 1,
        });
        
        this.logger.log(`Event ${event.id} queued for retry (attempt ${event.retryCount + 1})`);
      } else {
        // Enviar para DLQ após máximo de tentativas
        await this.rabbitMQService.publishToDLQ({
          ...event,
          finalError: error.message,
          maxRetriesExceeded: true,
        });
        
        this.logger.error(`Event ${event.id} sent to DLQ after ${event.retryCount} retries`);
      }
      
      throw error;
    }
  }
}
