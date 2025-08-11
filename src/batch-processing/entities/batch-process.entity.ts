import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum BatchStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('batch_processes')
export class BatchProcess {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('int')
  totalEvents: number;

  @Column('int', { default: 0 })
  processedEvents: number;

  @Column('int', { default: 0 })
  failedEvents: number;

  @Column({
    type: 'enum',
    enum: BatchStatus,
    default: BatchStatus.PENDING,
  })
  status: BatchStatus;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  errorMessage: string;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Business logic methods
  start(): void {
    this.status = BatchStatus.PROCESSING;
    this.startedAt = new Date();
  }

  complete(): void {
    this.status = BatchStatus.COMPLETED;
    this.completedAt = new Date();
  }

  fail(errorMessage: string): void {
    this.status = BatchStatus.FAILED;
    this.errorMessage = errorMessage;
    this.completedAt = new Date();
  }

  incrementProcessedEvents(): void {
    this.processedEvents += 1;
  }

  incrementFailedEvents(): void {
    this.failedEvents += 1;
  }

  getSuccessRate(): number {
    if (this.totalEvents === 0) return 0;
    return ((this.processedEvents - this.failedEvents) / this.totalEvents) * 100;
  }

  isCompleted(): boolean {
    return this.processedEvents + this.failedEvents >= this.totalEvents;
  }
}
