import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryService } from '../inventory.service';
import { Product } from '../entities/product.entity';
import { NotFoundException } from '@nestjs/common';

describe('InventoryService', () => {
  let service: InventoryService;
  let repository: Repository<Product>;

  const mockRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    count: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InventoryService,
        {
          provide: getRepositoryToken(Product),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<InventoryService>(InventoryService);
    repository = module.get<Repository<Product>>(getRepositoryToken(Product));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findBySku', () => {
    it('should return a product when found', async () => {
      const mockProduct = {
        id: '1',
        sku: 'TEST-001',
        name: 'Test Product',
        quantity: 10,
        minimumStock: 5,
      } as Product;

      mockRepository.findOne.mockResolvedValue(mockProduct);

      const result = await service.findBySku('TEST-001');

      expect(result).toEqual(mockProduct);
      expect(mockRepository.findOne).toHaveBeenCalledWith({
        where: { sku: 'TEST-001' },
      });
    });

    it('should throw NotFoundException when product not found', async () => {
      mockRepository.findOne.mockResolvedValue(null);

      await expect(service.findBySku('NONEXISTENT')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('updateQuantity', () => {
    it('should update product quantity successfully', async () => {
      const mockProduct = {
        id: '1',
        sku: 'TEST-001',
        name: 'Test Product',
        quantity: 10,
        minimumStock: 5,
        isLowStock: jest.fn().mockReturnValue(false),
      } as any;

      const updatedProduct = { ...mockProduct, quantity: 15 };

      mockRepository.findOne.mockResolvedValue(mockProduct);
      mockRepository.save.mockResolvedValue(updatedProduct);

      const result = await service.updateQuantity('TEST-001', 5);

      expect(result.quantity).toBe(15);
      expect(mockRepository.save).toHaveBeenCalledWith({
        ...mockProduct,
        quantity: 15,
      });
    });

    it('should throw error when trying to reduce quantity below zero', async () => {
      const mockProduct = {
        id: '1',
        sku: 'TEST-001',
        quantity: 5,
      } as Product;

      mockRepository.findOne.mockResolvedValue(mockProduct);

      await expect(service.updateQuantity('TEST-001', -10)).rejects.toThrow(
        'Cannot reduce quantity below zero',
      );
    });

    it('should warn about low stock when quantity falls below minimum', async () => {
      const mockProduct = {
        id: '1',
        sku: 'TEST-001',
        quantity: 10,
        minimumStock: 5,
        isLowStock: jest.fn().mockReturnValue(true),
      } as any;

      const updatedProduct = { ...mockProduct, quantity: 3 };

      mockRepository.findOne.mockResolvedValue(mockProduct);
      mockRepository.save.mockResolvedValue(updatedProduct);

      const loggerSpy = jest.spyOn(service['logger'], 'warn');

      await service.updateQuantity('TEST-001', -7);

      expect(loggerSpy).toHaveBeenCalledWith(
        expect.stringContaining('LOW STOCK ALERT'),
      );
    });
  });

  describe('getInventoryStatistics', () => {
    it('should return correct inventory statistics', async () => {
      const mockProducts = [
        { quantity: 10, price: 100 },
        { quantity: 20, price: 50 },
        { quantity: 5, price: 200 },
      ] as Product[];

      const mockLowStockProducts = [mockProducts[2]];

      mockRepository.find.mockResolvedValue(mockProducts);
      jest.spyOn(service, 'findLowStockProducts').mockResolvedValue(mockLowStockProducts);

      const result = await service.getInventoryStatistics();

      expect(result).toEqual({
        totalProducts: 3,
        lowStockProducts: 1,
        totalInventoryValue: 3000, // (10*100) + (20*50) + (5*200)
        averageStockLevel: 35/3, // (10+20+5)/3
      });
    });
  });

  describe('generateRestockRecommendations', () => {
    it('should generate restock recommendations for products needing restock', async () => {
      const mockProducts = [
        {
          sku: 'LOW-STOCK-001',
          quantity: 2,
          minimumStock: 10,
          calculateRecommendedOrderQuantity: jest.fn().mockReturnValue(8),
        },
        {
          sku: 'CRITICAL-001',
          quantity: 0,
          minimumStock: 5,
          calculateRecommendedOrderQuantity: jest.fn().mockReturnValue(5),
        },
      ] as any;

      jest.spyOn(service, 'findProductsNeedingRestock').mockResolvedValue(mockProducts);

      const result = await service.generateRestockRecommendations();

      expect(result).toHaveLength(2);
      expect(result[0].urgencyLevel).toBe('MEDIUM'); // 2/10 = 0.2
      expect(result[1].urgencyLevel).toBe('CRITICAL'); // 0/5 = 0
    });
  });
});
