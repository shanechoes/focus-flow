import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';

import { MusicPlaybackEvent } from '../entities/music-playback-event.entity';
import { Task, TaskStatus } from '../entities/task.entity';
import { User } from '../entities/user.entity';

@Injectable()
export class AdminAnalyticsService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    @InjectRepository(MusicPlaybackEvent)
    private readonly playbackEventRepository: Repository<MusicPlaybackEvent>,
  ) {}

  async getOverview() {
    const activeSince = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [totalUsers, activeUsers, totalTasks, completedTasks, topSongs, topPlaylists] =
      await Promise.all([
        this.userRepository.count(),
        this.userRepository.count({
          where: { lastLoginAt: MoreThanOrEqual(activeSince) },
        }),
        this.taskRepository.count(),
        this.taskRepository.count({ where: { status: TaskStatus.COMPLETED } }),
        this.playbackEventRepository
          .createQueryBuilder('play')
          .select('play.musicId', 'musicId')
          .addSelect('play.videoId', 'videoId')
          .addSelect('MAX(play.trackTitle)', 'title')
          .addSelect('MAX(play.artist)', 'artist')
          .addSelect('COUNT(play.id)', 'playCount')
          .groupBy('play.musicId')
          .addGroupBy('play.videoId')
          .orderBy('playCount', 'DESC')
          .take(5)
          .getRawMany(),
        this.playbackEventRepository
          .createQueryBuilder('play')
          .select('play.playlistId', 'playlistId')
          .addSelect('MAX(play.playlistName)', 'name')
          .addSelect('COUNT(play.id)', 'playCount')
          .where('play.playlistId IS NOT NULL')
          .groupBy('play.playlistId')
          .orderBy('playCount', 'DESC')
          .take(5)
          .getRawMany(),
      ]);

    const pendingTasks = totalTasks - completedTasks;
    const completedRate = totalTasks === 0 ? 0 : (completedTasks / totalTasks) * 100;

    return {
      totalUsers,
      activeUsers,
      activePeriodDays: 30,
      tasks: {
        total: totalTasks,
        completed: completedTasks,
        pending: pendingTasks,
        completedRate,
        pendingRate: totalTasks === 0 ? 0 : (pendingTasks / totalTasks) * 100,
      },
      topSongs: topSongs.map((song) => ({
        musicId: song.musicId === null ? null : Number(song.musicId),
        videoId: song.videoId ?? null,
        title: song.title,
        artist: song.artist ?? null,
        playCount: Number(song.playCount),
      })),
      topPlaylists: topPlaylists.map((playlist) => ({
        playlistId: Number(playlist.playlistId),
        name: playlist.name,
        playCount: Number(playlist.playCount),
      })),
    };
  }
}
