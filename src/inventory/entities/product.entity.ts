import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('products')
@Index(['sku'], { unique: true })
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  sku: string;

  @Column()
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column('decimal', { precision: 10, scale: 2 })
  price: number;

  @Column('int', { default: 0 })
  quantity: number;

  @Column('int', { default: 10 })
  minimumStock: number;

  @Column('int', { default: 100 })
  maximumStock: number;

  @Column({ default: 'active' })
  status: string;

  @Column('simple-array', { nullable: true })
  categories: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Métodos úteis para lógica de negócio
  isLowStock(): boolean {
    return this.quantity <= this.minimumStock;
  }

  needsRestock(): boolean {
    return this.quantity < this.minimumStock;
  }

  canFulfillOrder(requestedQuantity: number): boolean {
    return this.quantity >= requestedQuantity;
  }

  // Calcula quanto pedir para reposição
  calculateRecommendedOrderQuantity(): number {
    if (this.needsRestock()) {
      return this.maximumStock - this.quantity;
    }
    return 0;
  }
}
