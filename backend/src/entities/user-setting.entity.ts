import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  JoinColumn,
} from 'typeorm';

import { User } from './user.entity';

export enum Theme {
  LIGHT = 'Light',
  DARK = 'Dark',
}

export enum TimerPreset {
  POMODORO = 'Pomodoro',
  READING = 'Reading',
  SPRINT = 'Sprint',
  CUSTOM = 'Custom',
}

@Entity('user_settings')
export class UserSetting {
  @PrimaryGeneratedColumn({ unsigned: true })
  id: number;

  @Column({ name: 'user_id', type: 'int', unsigned: true, unique: true })
  userId: number;

  @Column({ type: 'enum', enum: Theme, default: Theme.LIGHT })
  theme: Theme;

  @Column({
    name: 'timer_preset',
    type: 'enum',
    enum: TimerPreset,
    default: TimerPreset.POMODORO,
  })
  timerPreset: TimerPreset;

  @Column({ name: 'focus_duration', type: 'int', unsigned: true, default: 25 })
  focusDuration: number;

  @Column({ name: 'short_break_duration', type: 'int', unsigned: true, default: 5 })
  shortBreakDuration: number;

  @Column({ name: 'long_break_duration', type: 'int', unsigned: true, default: 15 })
  longBreakDuration: number;

  @Column({
    name: 'sessions_before_long_break',
    type: 'int',
    unsigned: true,
    default: 4,
  })
  sessionsBeforeLongBreak: number;

  @OneToOne(() => User, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}
