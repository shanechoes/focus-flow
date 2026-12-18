import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from './user.entity';

@Entity('admin_audit_logs')
@Index('idx_admin_audit_logs_created_at', ['createdAt'])
export class AdminAuditLog {
  @PrimaryGeneratedColumn({ unsigned: true })
  id: number;

  @Column({ name: 'actor_user_id', type: 'int', unsigned: true, nullable: true })
  actorUserId: number | null;

  @Column({ length: 80 })
  action: string;

  @Column({ name: 'target_type', length: 60 })
  targetType: string;

  @Column({ name: 'target_id', type: 'int', unsigned: true, nullable: true })
  targetId: number | null;

  @Column({ type: 'json', nullable: true })
  details: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_user_id' })
  actor: User | null;
}
