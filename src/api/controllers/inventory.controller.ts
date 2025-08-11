import { Controller, Get, Post, Body, Param, HttpStatus, HttpCode } from '@nestjs/common';
import { InventoryService } from '../../inventory/inventory.service';
import { Product } from '../../inventory/entities/product.entity';

@Controller('api/inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  async getAllProducts(): Promise<Product[]> {
    return this.inventoryService.findAll();
  }

  @Get('statistics')
  async getInventoryStatistics() {
    return this.inventoryService.getInventoryStatistics();
  }

  @Get('low-stock')
  async getLowStockProducts(): Promise<Product[]> {
    return this.inventoryService.findLowStockProducts();
  }

  @Get('restock-recommendations')
  async getRestockRecommendations() {
    return this.inventoryService.generateRestockRecommendations();
  }

  @Get(':sku')
  async getProductBySku(@Param('sku') sku: string): Promise<Product> {
    return this.inventoryService.findBySku(sku);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createProduct(@Body() productData: Partial<Product>): Promise<Product> {
    return this.inventoryService.create(productData);
  }
}
