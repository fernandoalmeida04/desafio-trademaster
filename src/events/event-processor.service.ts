import { Injectable, Logger } from '@nestjs/common';
import { InventoryEvent, EventType } from './entities/inventory-event.entity';
import { InventoryService } from '../inventory/inventory.service';

/**
 * Service para processar diferentes tipos de eventos
 * 
 * Usei Strategy pattern aqui porque cada tipo de evento (venda, reposição, etc)
 * tem lógica diferente. Assim posso adicionar novos tipos sem mexer no código existente.
 */

export interface EventProcessingStrategy {
  process(event: InventoryEvent): Promise<void>;
}

@Injectable()
export class SaleEventStrategy implements EventProcessingStrategy {
  private readonly logger = new Logger(SaleEventStrategy.name);

  constructor(private readonly inventoryService: InventoryService) {}

  async process(event: InventoryEvent): Promise<void> {
    this.logger.log(`Processing sale event for product ${event.productSku}, quantity: ${event.quantity}`);
    
    const product = await this.inventoryService.findBySku(event.productSku);
    if (!product) {
      throw new Error(`Product with SKU ${event.productSku} not found`);
    }

    if (!product.canFulfillOrder(event.quantity)) {
      throw new Error(`Insufficient stock for product ${event.productSku}. Available: ${product.quantity}, Requested: ${event.quantity}`);
    }

    await this.inventoryService.updateQuantity(product.sku, -event.quantity);
    this.logger.log(`Sale processed: ${event.quantity} units of ${event.productSku} sold`);
  }
}

@Injectable()
export class RestockEventStrategy implements EventProcessingStrategy {
  private readonly logger = new Logger(RestockEventStrategy.name);

  constructor(private readonly inventoryService: InventoryService) {}

  async process(event: InventoryEvent): Promise<void> {
    this.logger.log(`Processing restock event for product ${event.productSku}, quantity: ${event.quantity}`);
    
    await this.inventoryService.updateQuantity(event.productSku, event.quantity);
    this.logger.log(`Restock processed: ${event.quantity} units of ${event.productSku} restocked`);
  }
}

@Injectable()
export class AdjustmentEventStrategy implements EventProcessingStrategy {
  private readonly logger = new Logger(AdjustmentEventStrategy.name);

  constructor(private readonly inventoryService: InventoryService) {}

  async process(event: InventoryEvent): Promise<void> {
    this.logger.log(`Processing adjustment event for product ${event.productSku}, quantity: ${event.quantity}`);
    
    // Para ajustes, a quantidade pode ser positiva ou negativa
    await this.inventoryService.updateQuantity(event.productSku, event.quantity);
    this.logger.log(`Adjustment processed: ${event.quantity} units adjustment for ${event.productSku}`);
  }
}

@Injectable()
export class ReturnEventStrategy implements EventProcessingStrategy {
  private readonly logger = new Logger(ReturnEventStrategy.name);

  constructor(private readonly inventoryService: InventoryService) {}

  async process(event: InventoryEvent): Promise<void> {
    this.logger.log(`Processing return event for product ${event.productSku}, quantity: ${event.quantity}`);
    
    // Devoluções adicionam inventário de volta
    await this.inventoryService.updateQuantity(event.productSku, event.quantity);
    this.logger.log(`Return processed: ${event.quantity} units of ${event.productSku} returned to inventory`);
  }
}

@Injectable()
export class DamageEventStrategy implements EventProcessingStrategy {
  private readonly logger = new Logger(DamageEventStrategy.name);

  constructor(private readonly inventoryService: InventoryService) {}

  async process(event: InventoryEvent): Promise<void> {
    this.logger.log(`Processing damage event for product ${event.productSku}, quantity: ${event.quantity}`);
    
    // Danos removem inventário
    await this.inventoryService.updateQuantity(event.productSku, -event.quantity);
    this.logger.log(`Damage processed: ${event.quantity} units of ${event.productSku} marked as damaged`);
  }
}

@Injectable()
export class EventProcessorService {
  private readonly logger = new Logger(EventProcessorService.name);
  private readonly strategies = new Map<EventType, EventProcessingStrategy>();

  constructor(
    private readonly inventoryService: InventoryService,
  ) {
    this.initializeStrategies();
  }

  private initializeStrategies(): void {
    this.strategies.set(EventType.SALE, new SaleEventStrategy(this.inventoryService));
    this.strategies.set(EventType.RESTOCK, new RestockEventStrategy(this.inventoryService));
    this.strategies.set(EventType.ADJUSTMENT, new AdjustmentEventStrategy(this.inventoryService));
    this.strategies.set(EventType.RETURN, new ReturnEventStrategy(this.inventoryService));
    this.strategies.set(EventType.DAMAGE, new DamageEventStrategy(this.inventoryService));
  }

  async processEvent(event: InventoryEvent): Promise<void> {
    const strategy = this.strategies.get(event.eventType);
    if (!strategy) {
      throw new Error(`No strategy found for event type: ${event.eventType}`);
    }

    this.logger.log(`Processing event ${event.id} of type ${event.eventType}`);
    
    try {
      await strategy.process(event);
      this.logger.log(`Successfully processed event ${event.id}`);
    } catch (error) {
      this.logger.error(`Failed to process event ${event.id}:`, error);
      throw error;
    }
  }

  // Método para adicionar novas estratégias dinamicamente
  addStrategy(eventType: EventType, strategy: EventProcessingStrategy): void {
    this.strategies.set(eventType, strategy);
    this.logger.log(`Added new strategy for event type: ${eventType}`);
  }
}
