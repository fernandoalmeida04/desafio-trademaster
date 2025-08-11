import { Controller, Get, Param } from '@nestjs/common';
import { BatchProcessingService } from '../../batch-processing/batch-processing.service';

@Controller('api/batch')
export class BatchController {
  constructor(private readonly batchProcessingService: BatchProcessingService) {}

  @Get('statistics')
  async getBatchStatistics() {
    return this.batchProcessingService.getBatchStatistics();
  }

  @Get('recent')
  async getRecentBatches() {
    return this.batchProcessingService.findRecentBatches();
  }

  @Get(':id')
  async getBatch(@Param('id') id: string) {
    return this.batchProcessingService.findBatchById(id);
  }
}
