import { Controller, Get } from '@nestjs/common';
import { RabbitMQService } from '../../rabbitmq/rabbitmq.service';

@Controller('api/health')
export class HealthController {
  constructor(private readonly rabbitMQService: RabbitMQService) {}

  @Get()
  async getHealth() {
    const isRabbitMQHealthy = this.rabbitMQService.getConnectionStatus();
    
    return {
      status: isRabbitMQHealthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      services: {
        api: 'healthy',
        database: 'healthy', // Poderia adicionar verificação real de saúde do DB
        rabbitmq: isRabbitMQHealthy ? 'healthy' : 'unhealthy',
      },
    };
  }

  @Get('rabbitmq')
  async getRabbitMQHealth() {
    const isHealthy = this.rabbitMQService.getConnectionStatus();
    
    return {
      status: isHealthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
    };
  }
}
