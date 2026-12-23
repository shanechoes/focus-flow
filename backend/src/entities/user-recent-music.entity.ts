import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from './user.entity';

@Entity('user_recent_music')
@Index(['userId', 'videoId'], { unique: true })
@Index(['userId', 'playedAt'])
export class UserRecentMusic {
  @PrimaryGeneratedColumn({ unsigned: true }) id: number;
  @Column({ name: 'user_id', type: 'int', unsigned: true }) userId: number;
  @Column({ name: 'video_id', length: 32 }) videoId: string;
  @Column({ length: 255 }) title: string;
  @Column({ name: 'channel_name', length: 255 }) channelName: string;
  @Column({
    name: 'thumbnail_url',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  thumbnailUrl: string | null;
  @CreateDateColumn({ name: 'played_at', type: 'timestamp' }) playedAt: Date;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}
