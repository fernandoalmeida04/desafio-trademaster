import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

export enum EventType {
  SALE = 'sale',
  RESTOCK = 'restock',
  ADJUSTMENT = 'adjustment',
  RETURN = 'return',
  DAMAGE = 'damage',
}

export enum EventStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  RETRYING = 'retrying',
}

@Entity('inventory_events')
@Index(['eventType', 'status'])
@Index(['productSku'])
@Index(['createdAt'])
export class InventoryEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  productSku: string;

  @Column({
    type: 'enum',
    enum: EventType,
  })
  eventType: EventType;

  @Column('int')
  quantity: number;

  @Column({
    type: 'enum',
    enum: EventStatus,
    default: EventStatus.PENDING,
  })
  status: EventStatus;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  orderId: string;

  @Column({ nullable: true })
  customerId: string;

  @Column('int', { default: 0 })
  retryCount: number;

  @Column({ nullable: true })
  errorMessage: string;

  @Column({ nullable: true })
  batchId: string;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  processedAt: Date;

  // Métodos úteis para controle de retry
  canRetry(maxRetries: number = 3): boolean {
    return this.retryCount < maxRetries && this.status === EventStatus.FAILED;
  }

  markAsProcessing(): void {
    this.status = EventStatus.PROCESSING;
  }

  markAsCompleted(): void {
    this.status = EventStatus.COMPLETED;
    this.processedAt = new Date();
  }

  markAsFailed(errorMessage: string): void {
    this.status = EventStatus.FAILED;
    this.errorMessage = errorMessage;
  }

  incrementRetryCount(): void {
    this.retryCount += 1;
    this.status = EventStatus.RETRYING;
  }
}
