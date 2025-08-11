import { IsEnum, IsString, IsNumber, IsOptional, IsUUID, Min } from 'class-validator';
import { EventType } from '../entities/inventory-event.entity';

export class CreateInventoryEventDto {
  @IsString()
  productSku: string;

  @IsEnum(EventType)
  eventType: EventType;

  @IsNumber()
  @Min(1)
  quantity: number;

  @IsOptional()
  @IsString()
  orderId?: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  metadata?: Record<string, any>;
}

export class ProcessEventDto {
  @IsUUID()
  eventId: string;
}
