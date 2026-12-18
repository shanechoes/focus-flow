import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

import { User } from './user.entity';
import { Task } from './task.entity';

export enum SessionType {
  FOCUS = 'Focus',
  SHORT_BREAK = 'Short Break',
  LONG_BREAK = 'Long Break',
}

export enum SessionStatus {
  RUNNING = 'Running',
  PAUSED = 'Paused',
  COMPLETED = 'Completed',
  INTERRUPTED = 'Interrupted',
}

@Entity('pomodoro_sessions')
export class PomodoroSession {
  @PrimaryGeneratedColumn({ unsigned: true })
  id: number;

  @Column({ name: 'user_id', type: 'int', unsigned: true })
  userId: number;

  @Column({ name: 'task_id', type: 'int', unsigned: true, nullable: true })
  taskId: number | null;

  @Column({ name: 'session_type', type: 'enum', enum: SessionType })
  sessionType: SessionType;

  @Column({ name: 'planned_duration_seconds', type: 'int', unsigned: true })
  plannedDurationSeconds: number;

  @Column({ name: 'actual_duration_seconds', type: 'int', unsigned: true, default: 0 })
  actualDurationSeconds: number;

  @Column({ name: 'started_at', type: 'datetime' })
  startedAt: Date;

  @Column({ name: 'ended_at', type: 'datetime', nullable: true })
  endedAt: Date | null;
  
  @Column({
    name: 'paused_at',
    type: 'datetime',
    nullable: true,
  })
  pausedAt: Date | null;

  @Column({
    name: 'total_paused_seconds',
    type: 'int',
    unsigned: true,
    default: 0,
  })
  totalPausedSeconds: number;

  @Column({
    type: 'enum',
    enum: SessionStatus,
    default: SessionStatus.INTERRUPTED,
  })
  status: SessionStatus;

  @ManyToOne(() => User, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Task, {
    nullable: true,
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({ name: 'task_id' })
  task: Task | null;
}
