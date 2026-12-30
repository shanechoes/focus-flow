import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('music_play_events')
@Index('idx_music_play_events_video', ['videoId'])
@Index('idx_music_play_events_playlist', ['playlistId'])
export class MusicPlaybackEvent {
  @PrimaryGeneratedColumn({ unsigned: true })
  id: number;

  @Column({ name: 'user_id', type: 'int', unsigned: true })
  userId: number;

  @Column({ name: 'music_id', type: 'int', unsigned: true, nullable: true })
  musicId: number | null;

  @Column({ name: 'video_id', type: 'varchar', length: 20, nullable: true })
  videoId: string | null;

  @Column({ name: 'playlist_id', type: 'int', unsigned: true, nullable: true })
  playlistId: number | null;

  @Column({ name: 'track_title', type: 'varchar', length: 255 })
  trackTitle: string;

  @Column({ name: 'artist', type: 'varchar', length: 255, nullable: true })
  artist: string | null;

  @Column({ name: 'playlist_name', type: 'varchar', length: 150, nullable: true })
  playlistName: string | null;

  @CreateDateColumn({ name: 'completed_at', type: 'timestamp' })
  completedAt: Date;
}
