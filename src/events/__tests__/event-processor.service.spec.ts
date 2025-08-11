import { Test, TestingModule } from '@nestjs/testing';
import { EventProcessorService, SaleEventStrategy } from '../event-processor.service';
import { InventoryService } from '../../inventory/inventory.service';
import { InventoryEvent, EventType } from '../entities/inventory-event.entity';

describe('EventProcessorService', () => {
  let service: EventProcessorService;
  let inventoryService: InventoryService;

  const mockInventoryService = {
    findBySku: jest.fn(),
    updateQuantity: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventProcessorService,
        {
          provide: InventoryService,
          useValue: mockInventoryService,
        },
      ],
    }).compile();

    service = module.get<EventProcessorService>(EventProcessorService);
    inventoryService = module.get<InventoryService>(InventoryService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('processEvent', () => {
    it('should process a sale event successfully', async () => {
      const mockEvent = {
        id: '1',
        productSku: 'TEST-001',
        eventType: EventType.SALE,
        quantity: 5,
      } as InventoryEvent;

      const mockProduct = {
        sku: 'TEST-001',
        quantity: 10,
        canFulfillOrder: jest.fn().mockReturnValue(true),
      };

      mockInventoryService.findBySku.mockResolvedValue(mockProduct);
      mockInventoryService.updateQuantity.mockResolvedValue({ ...mockProduct, quantity: 5 });

      await service.processEvent(mockEvent);

      expect(mockInventoryService.findBySku).toHaveBeenCalledWith('TEST-001');
      expect(mockInventoryService.updateQuantity).toHaveBeenCalledWith('TEST-001', -5);
    });

    it('should throw error for insufficient stock', async () => {
      const mockEvent = {
        id: '1',
        productSku: 'TEST-001',
        eventType: EventType.SALE,
        quantity: 15,
      } as InventoryEvent;

      const mockProduct = {
        sku: 'TEST-001',
        quantity: 10,
        canFulfillOrder: jest.fn().mockReturnValue(false),
      };

      mockInventoryService.findBySku.mockResolvedValue(mockProduct);

      await expect(service.processEvent(mockEvent)).rejects.toThrow(
        'Insufficient stock',
      );
    });

    it('should process a restock event successfully', async () => {
      const mockEvent = {
        id: '2',
        productSku: 'TEST-001',
        eventType: EventType.RESTOCK,
        quantity: 20,
      } as InventoryEvent;

      mockInventoryService.updateQuantity.mockResolvedValue({});

      await service.processEvent(mockEvent);

      expect(mockInventoryService.updateQuantity).toHaveBeenCalledWith('TEST-001', 20);
    });

    it('should throw error for unknown event type', async () => {
      const mockEvent = {
        id: '3',
        productSku: 'TEST-001',
        eventType: 'UNKNOWN' as EventType,
        quantity: 5,
      } as InventoryEvent;

      await expect(service.processEvent(mockEvent)).rejects.toThrow(
        'No strategy found for event type',
      );
    });
  });

  describe('addStrategy', () => {
    it('should allow adding new strategies', () => {
      const customStrategy = {
        process: jest.fn(),
      };

      service.addStrategy(EventType.ADJUSTMENT, customStrategy);

      // Testar se a nova estratégia é usada
      expect(() => service.processEvent({
        eventType: EventType.ADJUSTMENT,
      } as InventoryEvent)).not.toThrow();
    });
  });
});

describe('SaleEventStrategy', () => {
  let strategy: SaleEventStrategy;
  let inventoryService: InventoryService;

  const mockInventoryService = {
    findBySku: jest.fn(),
    updateQuantity: jest.fn(),
  };

  beforeEach(async () => {
    strategy = new SaleEventStrategy(mockInventoryService as any);
    inventoryService = mockInventoryService as any;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should process sale event when stock is sufficient', async () => {
    const mockEvent = {
      productSku: 'TEST-001',
      quantity: 5,
    } as InventoryEvent;

    const mockProduct = {
      sku: 'TEST-001',
      quantity: 10,
      canFulfillOrder: jest.fn().mockReturnValue(true),
    };

    mockInventoryService.findBySku.mockResolvedValue(mockProduct);
    mockInventoryService.updateQuantity.mockResolvedValue({});

    await strategy.process(mockEvent);

    expect(mockInventoryService.findBySku).toHaveBeenCalledWith('TEST-001');
    expect(mockProduct.canFulfillOrder).toHaveBeenCalledWith(5);
    expect(mockInventoryService.updateQuantity).toHaveBeenCalledWith('TEST-001', -5);
  });

  it('should throw error when product not found', async () => {
    const mockEvent = {
      productSku: 'NONEXISTENT',
      quantity: 5,
    } as InventoryEvent;

    mockInventoryService.findBySku.mockResolvedValue(null);

    await expect(strategy.process(mockEvent)).rejects.toThrow(
      'Product with SKU NONEXISTENT not found',
    );
  });

  it('should throw error when insufficient stock', async () => {
    const mockEvent = {
      productSku: 'TEST-001',
      quantity: 15,
    } as InventoryEvent;

    const mockProduct = {
      sku: 'TEST-001',
      quantity: 10,
      canFulfillOrder: jest.fn().mockReturnValue(false),
    };

    mockInventoryService.findBySku.mockResolvedValue(mockProduct);

    await expect(strategy.process(mockEvent)).rejects.toThrow(
      'Insufficient stock for product TEST-001',
    );
  });
});
