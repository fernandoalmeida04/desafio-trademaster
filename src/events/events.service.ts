import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryEvent, EventStatus } from './entities/inventory-event.entity';
import { CreateInventoryEventDto } from './dto/create-inventory-event.dto';

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    @InjectRepository(InventoryEvent)
    private readonly eventRepository: Repository<InventoryEvent>,
  ) {}

  async createEvent(createEventDto: CreateInventoryEventDto): Promise<InventoryEvent> {
    const event = this.eventRepository.create(createEventDto);
    const savedEvent = await this.eventRepository.save(event);
    
    this.logger.log(`Created event ${savedEvent.id} for product ${savedEvent.productSku}`);
    return savedEvent;
  }

  async findById(id: string): Promise<InventoryEvent> {
    return this.eventRepository.findOne({ where: { id } });
  }

  async updateEventStatus(
    eventId: string,
    status: EventStatus,
    errorMessage?: string,
  ): Promise<InventoryEvent> {
    const event = await this.findById(eventId);
    if (!event) {
      throw new Error(`Event with id ${eventId} not found`);
    }

    event.status = status;
    if (errorMessage) {
      event.errorMessage = errorMessage;
    }
    if (status === EventStatus.COMPLETED) {
      event.processedAt = new Date();
    }

    return this.eventRepository.save(event);
  }

  async markEventAsProcessing(eventId: string): Promise<InventoryEvent> {
    return this.updateEventStatus(eventId, EventStatus.PROCESSING);
  }

  async markEventAsCompleted(eventId: string): Promise<InventoryEvent> {
    return this.updateEventStatus(eventId, EventStatus.COMPLETED);
  }

  async markEventAsFailed(eventId: string, errorMessage: string): Promise<InventoryEvent> {
    return this.updateEventStatus(eventId, EventStatus.FAILED, errorMessage);
  }

  async incrementRetryCount(eventId: string): Promise<InventoryEvent> {
    const event = await this.findById(eventId);
    if (!event) {
      throw new Error(`Event with id ${eventId} not found`);
    }

    event.incrementRetryCount();
    return this.eventRepository.save(event);
  }

  async findPendingEvents(limit: number = 100): Promise<InventoryEvent[]> {
    return this.eventRepository.find({
      where: { status: EventStatus.PENDING },
      take: limit,
      order: { createdAt: 'ASC' },
    });
  }

  async findFailedEventsForRetry(maxRetries: number = 3): Promise<InventoryEvent[]> {
    return this.eventRepository
      .createQueryBuilder('event')
      .where('event.status = :status', { status: EventStatus.FAILED })
      .andWhere('event.retryCount < :maxRetries', { maxRetries })
      .orderBy('event.createdAt', 'ASC')
      .getMany();
  }

  async getEventStatistics(): Promise<{
    total: number;
    pending: number;
    processing: number;
    completed: number;
    failed: number;
  }> {
    const [total, pending, processing, completed, failed] = await Promise.all([
      this.eventRepository.count(),
      this.eventRepository.count({ where: { status: EventStatus.PENDING } }),
      this.eventRepository.count({ where: { status: EventStatus.PROCESSING } }),
      this.eventRepository.count({ where: { status: EventStatus.COMPLETED } }),
      this.eventRepository.count({ where: { status: EventStatus.FAILED } }),
    ]);

    return { total, pending, processing, completed, failed };
  }
}
