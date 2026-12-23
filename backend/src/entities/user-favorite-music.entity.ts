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

@Entity('user_favorite_music')
@Index(['userId', 'videoId'], { unique: true })
@Index(['userId', 'musicType', 'musicId'], { unique: true })
@Index(['userId', 'createdAt'])
export class UserFavoriteMusic {
  @PrimaryGeneratedColumn({ unsigned: true }) id: number;
  @Column({ name: 'user_id', type: 'int', unsigned: true }) userId: number;
  @Column({ name: 'video_id', type: 'varchar', length: 32, nullable: true }) videoId: string | null;
  @Column({ name: 'music_type', type: 'enum', enum: ['youtube', 'my_music'], default: 'youtube' }) musicType: 'youtube' | 'my_music';
  @Column({ name: 'music_id', type: 'int', unsigned: true, nullable: true }) musicId: number | null;
  @Column({ length: 255 }) title: string;
  @Column({ name: 'channel_name', length: 255 }) channelName: string;
  @Column({
    name: 'thumbnail_url',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  thumbnailUrl: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamp' }) createdAt: Date;
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}
