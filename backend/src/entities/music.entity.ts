import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';

import { User } from './user.entity';

export enum MusicType {
  DEFAULT = 'Default',
  UPLOADED = 'Uploaded',
}

@Entity('music')
export class Music {
  @PrimaryGeneratedColumn({ unsigned: true })
  id: number;

  @Column({ name: 'user_id', type: 'int', unsigned: true, nullable: true })
  userId: number | null;

  @Column({ length: 150 })
  title: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  artist: string | null;

  @Column({ name: 'file_path', length: 255 })
  filePath: string;

  @Column({ name:'music_type', type: 'enum', enum: MusicType })
  musicType: MusicType;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;
}
