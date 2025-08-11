import { Module } from '@nestjs/common';
import { InventoryController } from './controllers/inventory.controller';
import { EventsController } from './controllers/events.controller';
import { BatchController } from './controllers/batch.controller';
import { HealthController } from './controllers/health.controller';
import { InventoryModule } from '../inventory/inventory.module';
import { EventsModule } from '../events/events.module';
import { BatchProcessingModule } from '../batch-processing/batch-processing.module';
import { RabbitMQModule } from '../rabbitmq/rabbitmq.module';

@Module({
  imports: [InventoryModule, EventsModule, BatchProcessingModule, RabbitMQModule],
  controllers: [InventoryController, EventsController, BatchController, HealthController],
})
export class ApiModule {}
