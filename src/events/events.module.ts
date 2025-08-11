import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventsService } from './events.service';
import { EventProcessorService } from './event-processor.service';
import { EventConsumerService } from './event-consumer.service';
import { InventoryEvent } from './entities/inventory-event.entity';
import { RabbitMQModule } from '../rabbitmq/rabbitmq.module';
import { InventoryModule } from '../inventory/inventory.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([InventoryEvent]),
    RabbitMQModule,
    InventoryModule,
  ],
  providers: [EventsService, EventProcessorService, EventConsumerService],
  exports: [EventsService, EventProcessorService, EventConsumerService],
})
export class EventsModule {}
