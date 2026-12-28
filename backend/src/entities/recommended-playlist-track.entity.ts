import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { RecommendedPlaylist } from './recommended-playlist.entity';

@Entity('recommended_playlist_tracks')
@Index('uq_recommended_playlist_video', ['playlistId', 'videoId'], {
  unique: true,
})
export class RecommendedPlaylistTrack {
  @PrimaryGeneratedColumn({ unsigned: true })
  id: number;

  @Column({ name: 'playlist_id', type: 'int', unsigned: true })
  playlistId: number;

  @Column({ name: 'video_id', length: 20 })
  videoId: string;

  @Column({ length: 255 })
  title: string;

  @Column({ name: 'channel_title', length: 255 })
  channelTitle: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  thumbnail: string | null;

  @Column({ type: 'int', unsigned: true })
  position: number;

  @ManyToOne(() => RecommendedPlaylist, (playlist) => playlist.tracks, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'playlist_id' })
  playlist: RecommendedPlaylist;
}
