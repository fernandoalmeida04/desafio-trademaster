import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { BatchProcess, BatchStatus } from './entities/batch-process.entity';
import { InventoryEvent } from '../events/entities/inventory-event.entity';
import { EventConsumerService } from '../events/event-consumer.service';

@Injectable()
export class BatchProcessingService {
  private readonly logger = new Logger(BatchProcessingService.name);
  private currentBatch: InventoryEvent[] = [];
  private readonly batchSize: number;
  private readonly batchTimeoutMs: number;
  private batchTimer: any = null;

  // Configurações do batch - vem do .env
  constructor(
    @InjectRepository(BatchProcess)
    private readonly batchRepository: Repository<BatchProcess>,
    private readonly configService: ConfigService,
    @Inject(forwardRef(() => EventConsumerService))
    private readonly eventConsumerService: EventConsumerService,
  ) {
    this.batchSize = this.configService.get<number>('BATCH_SIZE', 100);
    this.batchTimeoutMs = this.configService.get<number>('BATCH_TIMEOUT_MS', 5000);
  }

  async addEventToBatch(event: InventoryEvent): Promise<void> {
    this.currentBatch.push(event);
    
    this.logger.debug(`Added event ${event.id} to batch. Current batch size: ${this.currentBatch.length}`);

    // Iniciar timer do lote se for o primeiro evento
    if (this.currentBatch.length === 1) {
      this.startBatchTimer();
    }

    // Processar lote se atingir o tamanho configurado
    if (this.currentBatch.length >= this.batchSize) {
      await this.processBatch();
    }
  }

  private startBatchTimer(): void {
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
    }

    this.batchTimer = setTimeout(async () => {
      if (this.currentBatch.length > 0) {
        this.logger.log(`Batch timeout reached. Processing ${this.currentBatch.length} events`);
        await this.processBatch();
      }
    }, this.batchTimeoutMs);
  }

  private async processBatch(): Promise<void> {
    if (this.currentBatch.length === 0) return;

    const eventsToProcess = [...this.currentBatch];
    this.currentBatch = [];

    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }

    const batchProcess = await this.createBatchProcess(eventsToProcess.length);
    
    this.logger.log(`Starting batch processing for ${eventsToProcess.length} events (Batch ID: ${batchProcess.id})`);

    try {
      batchProcess.start();
      await this.batchRepository.save(batchProcess);

      // Processar eventos concorrentemente com paralelismo controlado
      const results = await this.processEventsInParallel(eventsToProcess, batchProcess.id);
      
      // Atualizar estatísticas do lote
      batchProcess.processedEvents = results.filter(r => r.success).length;
      batchProcess.failedEvents = results.filter(r => !r.success).length;

      if (batchProcess.failedEvents === 0) {
        batchProcess.complete();
      } else {
        batchProcess.fail(`${batchProcess.failedEvents} events failed processing`);
      }

      await this.batchRepository.save(batchProcess);

      this.logger.log(`Batch ${batchProcess.id} completed: ${batchProcess.processedEvents} succeeded, ${batchProcess.failedEvents} failed`);
    } catch (error) {
      this.logger.error(`Batch processing failed for batch ${batchProcess.id}:`, error);
      batchProcess.fail(error.message);
      await this.batchRepository.save(batchProcess);
    }
  }

  private async processEventsInParallel(
    events: InventoryEvent[],
    batchId: string,
  ): Promise<Array<{ eventId: string; success: boolean; error?: string }>> {
    const concurrencyLimit = 10; // Máximo 10 eventos em paralelo pra não sobrecarregar
    const results: Array<{ eventId: string; success: boolean; error?: string }> = [];

    // Marca todos os eventos com o ID do batch
    for (const event of events) {
      event.batchId = batchId;
    }

    // Processa em chunks pra controlar concorrência
    for (let i = 0; i < events.length; i += concurrencyLimit) {
      const chunk = events.slice(i, i + concurrencyLimit);
      
      const chunkResults = await Promise.allSettled(
        chunk.map(async (event) => {
          try {
            await this.eventConsumerService.processEvent(event);
            return { eventId: event.id, success: true };
          } catch (error) {
            this.logger.error(`Failed to process event ${event.id} in batch ${batchId}:`, error);
            return { eventId: event.id, success: false, error: error.message };
          }
        })
      );

      // Coletar resultados
      chunkResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          results.push({
            eventId: chunk[index].id,
            success: false,
            error: result.reason?.message || 'Unknown error',
          });
        }
      });
    }

    return results;
  }

  private async createBatchProcess(totalEvents: number): Promise<BatchProcess> {
    const batchProcess = this.batchRepository.create({
      totalEvents,
      metadata: {
        startTime: new Date().toISOString(),
        batchSize: this.batchSize,
        batchTimeoutMs: this.batchTimeoutMs,
      },
    });

    return this.batchRepository.save(batchProcess);
  }

  // Job que roda a cada 30 segundos pra processar eventos pendentes
  @Cron(CronExpression.EVERY_30_SECONDS)
  async handleScheduledBatchProcessing(): Promise<void> {
    if (this.currentBatch.length > 0) {
      this.logger.log(`Scheduled batch processing: ${this.currentBatch.length} events pending`);
      await this.processBatch();
    }
  }

  async getBatchStatistics(): Promise<{
    totalBatches: number;
    pendingBatches: number;
    processingBatches: number;
    completedBatches: number;
    failedBatches: number;
    averageSuccessRate: number;
  }> {
    const [total, pending, processing, completed, failed] = await Promise.all([
      this.batchRepository.count(),
      this.batchRepository.count({ where: { status: BatchStatus.PENDING } }),
      this.batchRepository.count({ where: { status: BatchStatus.PROCESSING } }),
      this.batchRepository.count({ where: { status: BatchStatus.COMPLETED } }),
      this.batchRepository.count({ where: { status: BatchStatus.FAILED } }),
    ]);

    // Calcular taxa média de sucesso
    const completedBatches = await this.batchRepository.find({
      where: { status: BatchStatus.COMPLETED },
    });

    const averageSuccessRate = completedBatches.length > 0
      ? completedBatches.reduce((sum, batch) => sum + batch.getSuccessRate(), 0) / completedBatches.length
      : 0;

    return {
      totalBatches: total,
      pendingBatches: pending,
      processingBatches: processing,
      completedBatches: completed,
      failedBatches: failed,
      averageSuccessRate,
    };
  }

  async findBatchById(id: string): Promise<BatchProcess> {
    return this.batchRepository.findOne({ where: { id } });
  }

  async findRecentBatches(limit: number = 10): Promise<BatchProcess[]> {
    return this.batchRepository.find({
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }
}
