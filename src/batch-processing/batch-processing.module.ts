import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BatchProcessingService } from './batch-processing.service';
import { BatchProcess } from './entities/batch-process.entity';
import { EventsModule } from '../events/events.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([BatchProcess]),
    forwardRef(() => EventsModule),
  ],
  providers: [BatchProcessingService],
  exports: [BatchProcessingService],
})
export class BatchProcessingModule {}
