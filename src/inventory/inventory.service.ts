import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from './entities/product.entity';

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
  ) {}

  async findAll(): Promise<Product[]> {
    return this.productRepository.find();
  }

  async findById(id: string): Promise<Product> {
    const product = await this.productRepository.findOne({ where: { id } });
    if (!product) {
      throw new NotFoundException(`Product with id ${id} not found`);
    }
    return product;
  }

  async findBySku(sku: string): Promise<Product> {
    const product = await this.productRepository.findOne({ where: { sku } });
    if (!product) {
      throw new NotFoundException(`Product with SKU ${sku} not found`);
    }
    return product;
  }

  async create(productData: Partial<Product>): Promise<Product> {
    const product = this.productRepository.create(productData);
    const savedProduct = await this.productRepository.save(product);
    
    this.logger.log(`Created product ${savedProduct.sku}: ${savedProduct.name}`);
    return savedProduct;
  }

  async updateQuantity(sku: string, quantityChange: number): Promise<Product> {
    const product = await this.findBySku(sku);
    const newQuantity = product.quantity + quantityChange;
    
    // Verifica se pode reduzir tanto assim
    if (newQuantity < 0) {
      throw new Error(`Cannot reduce quantity below zero for product ${sku}. Current: ${product.quantity}, Change: ${quantityChange}`);
    }

    product.quantity = newQuantity;
    const updatedProduct = await this.productRepository.save(product);

    this.logger.log(`Updated quantity for ${sku}: ${product.quantity - quantityChange} -> ${newQuantity}`);
    
    // Alerta se ficou com estoque baixo
    if (updatedProduct.isLowStock()) {
      this.logger.warn(`⚠️ LOW STOCK ALERT: Product ${sku} quantity (${newQuantity}) is below minimum stock (${updatedProduct.minimumStock})`);
    }

    return updatedProduct;
  }

  async findLowStockProducts(): Promise<Product[]> {
    return this.productRepository
      .createQueryBuilder('product')
      .where('product.quantity <= product.minimumStock')
      .andWhere('product.status = :status', { status: 'active' })
      .getMany();
  }

  async findProductsNeedingRestock(): Promise<Product[]> {
    return this.productRepository
      .createQueryBuilder('product')
      .where('product.quantity < product.minimumStock')
      .andWhere('product.status = :status', { status: 'active' })
      .getMany();
  }

  async getInventoryStatistics(): Promise<{
    totalProducts: number;
    lowStockProducts: number;
    totalInventoryValue: number;
    averageStockLevel: number;
  }> {
    const products = await this.findAll();
    const lowStockProducts = await this.findLowStockProducts();
    
    const totalProducts = products.length;
    const totalInventoryValue = products.reduce((sum, product) => sum + (product.quantity * product.price), 0);
    const averageStockLevel = products.length > 0 
      ? products.reduce((sum, product) => sum + product.quantity, 0) / products.length 
      : 0;

    return {
      totalProducts,
      lowStockProducts: lowStockProducts.length,
      totalInventoryValue,
      averageStockLevel,
    };
  }

  async generateRestockRecommendations(): Promise<Array<{
    product: Product;
    recommendedOrderQuantity: number;
    urgencyLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  }>> {
    const productsNeedingRestock = await this.findProductsNeedingRestock();
    
    return productsNeedingRestock.map(product => {
      const recommendedOrderQuantity = product.calculateRecommendedOrderQuantity();
      let urgencyLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      
      const stockRatio = product.quantity / product.minimumStock;
      if (stockRatio <= 0) {
        urgencyLevel = 'CRITICAL';
      } else if (stockRatio <= 0.3) {
        urgencyLevel = 'HIGH';
      } else if (stockRatio <= 0.7) {
        urgencyLevel = 'MEDIUM';
      } else {
        urgencyLevel = 'LOW';
      }

      return {
        product,
        recommendedOrderQuantity,
        urgencyLevel,
      };
    });
  }
}
