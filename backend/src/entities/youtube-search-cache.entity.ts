import { Entity, PrimaryGeneratedColumn, Column, Index } from 'typeorm';

@Entity('youtube_search_cache')
@Index(['searchQuery'], { unique: true })
@Index(['expiresAt'])
export class YouTubeSearchCache {
  @PrimaryGeneratedColumn({ unsigned: true }) id: number;
  @Column({ name: 'search_query', length: 255 }) searchQuery: string;
  @Column({ type: 'json' }) results: object;
  @Column({ name: 'cached_at', type: 'timestamp' }) cachedAt: Date;
  @Column({ name: 'expires_at', type: 'timestamp' }) expiresAt: Date;
}
