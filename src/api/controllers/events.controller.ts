import { Controller, Get, Post, Body, Param, HttpStatus, HttpCode } from '@nestjs/common';
import { EventsService } from '../../events/events.service';
import { RabbitMQService } from '../../rabbitmq/rabbitmq.service';
import { CreateInventoryEventDto } from '../../events/dto/create-inventory-event.dto';

@Controller('api/events')
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly rabbitMQService: RabbitMQService,
  ) {}

  @Get('statistics')
  async getEventStatistics() {
    return this.eventsService.getEventStatistics();
  }

  @Get(':id')
  async getEvent(@Param('id') id: string) {
    return this.eventsService.findById(id);
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async createEvent(@Body() createEventDto: CreateInventoryEventDto) {
    // Publicar evento no RabbitMQ para processamento
    await this.rabbitMQService.publishInventoryEvent(createEventDto);
    
    return {
      message: 'Event queued for processing',
      event: createEventDto,
    };
  }

  @Post('bulk')
  @HttpCode(HttpStatus.ACCEPTED)
  async createBulkEvents(@Body() events: CreateInventoryEventDto[]) {
    // Publicar todos os eventos no RabbitMQ
    const publishPromises = events.map(event => 
      this.rabbitMQService.publishInventoryEvent(event)
    );
    
    await Promise.all(publishPromises);
    
    return {
      message: `${events.length} events queued for processing`,
      eventsCount: events.length,
    };
  }
}
