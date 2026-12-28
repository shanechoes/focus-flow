import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { existsSync, unlinkSync } from 'fs';
import { extname, join, resolve } from 'path';

import { Music, MusicType } from '../entities/music.entity';
import { ConfigService } from '@nestjs/config';
import { UserRecentMusic } from '../entities/user-recent-music.entity';
import { UserFavoriteMusic } from '../entities/user-favorite-music.entity';
import { YouTubeSearchCache } from '../entities/youtube-search-cache.entity';
import { FavoriteMusicDto } from './dto/favorite-music.dto';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class MusicService {
  constructor(
    @InjectRepository(Music)
    private readonly musicRepository: Repository<Music>,
    @InjectRepository(UserRecentMusic)
    private readonly recentRepository: Repository<UserRecentMusic>,
    @InjectRepository(UserFavoriteMusic)
    private readonly favoriteRepository: Repository<UserFavoriteMusic>,
    @InjectRepository(YouTubeSearchCache)
    private readonly cacheRepository: Repository<YouTubeSearchCache>,
    private readonly configService: ConfigService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT, {
    name: 'youtube-search-cache-cleanup',
  })
  async cleanupExpiredYouTubeSearchCache() {
    return this.cacheRepository
      .createQueryBuilder()
      .delete()
      .from(YouTubeSearchCache)
      .where('expires_at <= NOW()')
      .execute();
  }

  // Mencari musik dari YouTube
  async searchYouTube(query: string) {
    const keyword = query?.trim().replace(/\s+/g, ' ');

    if (!keyword || keyword.length < 2) {
      throw new BadRequestException('Masukkan kata kunci minimal 2 karakter.');
    }

    const normalized = keyword.toLocaleLowerCase();
    const cached = await this.cacheRepository.findOne({
      where: { searchQuery: normalized },
    });
    if (cached && cached.expiresAt.getTime() > Date.now())
      return cached.results;
    const apiKey = this.configService.get<string>('YOUTUBE_API_KEY');

    if (!apiKey) {
      throw new BadRequestException('YouTube API Key belum dikonfigurasi.');
    }

    const params = new URLSearchParams({
      part: 'snippet',
      q: keyword,
      type: 'video',
      maxResults: '10',
      videoEmbeddable: 'true',
      key: apiKey,
    });

    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => null);

      if (response.status === 403) {
        throw new BadRequestException(
          'Kuota YouTube API habis atau akses API ditolak.',
        );
      }

      throw new BadRequestException(
        errorData?.error?.message || 'Gagal mengambil hasil pencarian YouTube.',
      );
    }

    const data = await response.json();

    const result = {
      items: (data.items ?? []).map((item: any) => ({
        videoId: item.id.videoId,
        title: item.snippet.title,
        channelTitle: item.snippet.channelTitle,
        thumbnail:
          item.snippet.thumbnails?.medium?.url ??
          item.snippet.thumbnails?.default?.url,
        publishedAt: item.snippet.publishedAt,
      })),
    };
    const ttl = Number(
      this.configService.get<string>('YOUTUBE_SEARCH_CACHE_TTL_SECONDS') ??
        604800,
    );
    const expiresAt = new Date(Date.now() + Math.max(60, ttl) * 1000);
    if (cached)
      await this.cacheRepository.save({
        ...cached,
        results: result,
        cachedAt: new Date(),
        expiresAt,
      });
    else
      await this.cacheRepository.save(
        this.cacheRepository.create({
          searchQuery: normalized,
          results: result,
          cachedAt: new Date(),
          expiresAt,
        }),
      );
    return result;
  }

  async getRecent(userId: number) {
    return this.recentRepository.find({
      where: { userId },
      order: { playedAt: 'DESC' },
      take: 10,
    });
  }
  async recordRecent(userId: number, item: any) {
    const data = {
      userId,
      videoId: item.videoId,
      title: item.title,
      channelName: item.channelName,
      thumbnailUrl: item.thumbnailUrl ?? null,
    };
    const existing = await this.recentRepository.findOne({
      where: { userId, videoId: item.videoId },
    });
    return this.recentRepository.save(
      existing
        ? { ...existing, ...data, playedAt: new Date() }
        : this.recentRepository.create(data),
    );
  }
  async deleteRecent(userId: number, id: number) {
    const item = await this.recentRepository.findOne({ where: { id, userId } });
    if (item) await this.recentRepository.remove(item);
    return { success: true };
  }
  async getFavorites(userId: number) {
    const favorites = await this.favoriteRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    const localIds = favorites.filter((item) => item.musicType === 'my_music').map((item) => item.musicId).filter((id): id is number => id !== null);
    const ownedMusic = localIds.length ? await this.musicRepository.find({ where: { id: In(localIds), userId, musicType: MusicType.UPLOADED } }) : [];
    const ownedById = new Map(ownedMusic.map((item) => [item.id, item]));
    const result: Array<Record<string, unknown>> = [];
    for (const favorite of favorites) {
      if (favorite.musicType === 'my_music') {
        const music = favorite.musicId ? ownedById.get(favorite.musicId) : undefined;
        if (music) result.push({ ...favorite, musicType: 'my_music', musicId: music.id, videoId: null, title: music.title, channelName: 'Personal Music', thumbnailUrl: null });
        continue;
      }
      result.push({ ...favorite, musicType: 'youtube', musicId: null });
    }
    return result;
  }
  async addFavorite(userId: number, item: FavoriteMusicDto) {
    if (item.musicType === 'my_music') {
      const music = await this.musicRepository.findOne({ where: { id: item.musicId, userId, musicType: MusicType.UPLOADED } });
      if (!music) throw new NotFoundException('Musik milikmu tidak ditemukan.');
      const existing = await this.favoriteRepository.findOne({ where: { userId, musicType: 'my_music', musicId: music.id } });
      if (existing) return existing;
      return this.favoriteRepository.save(this.favoriteRepository.create({ userId, musicType: 'my_music', musicId: music.id, videoId: null, title: music.title, channelName: 'Personal Music', thumbnailUrl: null }));
    }
    if (!item.videoId?.trim()) throw new BadRequestException('Video ID YouTube wajib diisi.');
    const existing = await this.favoriteRepository.findOne({ where: { userId, videoId: item.videoId, musicType: 'youtube' } });
    if (existing) return existing;
    return this.favoriteRepository.save(
      this.favoriteRepository.create({
        userId,
        musicType: 'youtube',
        musicId: null,
        videoId: item.videoId,
        title: item.title,
        channelName: item.channelName,
        thumbnailUrl: item.thumbnailUrl ?? null,
      }),
    );
  }
  async deleteFavorite(userId: number, id: number) {
    const item = await this.favoriteRepository.findOne({
      where: { id, userId },
    });
    if (item) await this.favoriteRepository.remove(item);
    return { success: true };
  }

  // Menampilkan musik bawaan
  async getDefaultMusic() {
    return this.musicRepository.find({
      where: {
        musicType: MusicType.DEFAULT,
      },
      order: {
        createdAt: 'ASC',
      },
    });
  }

  // Menampilkan musik milik pengguna
  async getMyMusic(userId: number) {
    return this.musicRepository.find({
      where: {
        userId,
        musicType: MusicType.UPLOADED,
      },
      order: {
        createdAt: 'DESC',
      },
    });
  }

  // Mengunggah musik
  async uploadMusic(userId: number, file: Express.Multer.File, title?: string) {
    if (!file) {
      throw new BadRequestException('File musik wajib diunggah.');
    }

    const music = this.musicRepository.create({
      userId,
      title: title?.trim() || file.originalname.replace(/\.[^/.]+$/, ''),
      artist: null,
      filePath: `uploads/music/${file.filename}`,
      musicType: MusicType.UPLOADED,
    });

    try {
      return await this.musicRepository.save(music);
    } catch (error) {
      if (existsSync(file.path)) {
        unlinkSync(file.path);
      }

      throw error;
    }
  }

  // Menghapus musik milik pengguna
  async deleteMusic(userId: number, id: number) {
    const music = await this.musicRepository.findOne({
      where: {
        id,
        userId,
        musicType: MusicType.UPLOADED,
      },
    });

    if (!music) {
      throw new NotFoundException('Musik tidak ditemukan.');
    }

    const uploadDirectory = resolve(process.cwd(), 'uploads/music');

    const filePath = resolve(process.cwd(), music.filePath);

    if (
      !filePath.startsWith(uploadDirectory + '\\') &&
      !filePath.startsWith(uploadDirectory + '/')
    ) {
      throw new ForbiddenException('Lokasi file tidak valid.');
    }

    if (existsSync(filePath)) {
      unlinkSync(filePath);
    }

    await this.musicRepository.remove(music);

    return {
      message: 'Musik berhasil dihapus.',
    };
  }

  // Mengambil file audio untuk diputar
  async getMusicFile(userId: number, id: number) {
    const music = await this.musicRepository.findOne({
      where: { id },
    });

    if (!music) {
      throw new NotFoundException('Musik tidak ditemukan.');
    }

    if (music.musicType === MusicType.UPLOADED && music.userId !== userId) {
      throw new ForbiddenException('Kamu tidak memiliki akses ke musik ini.');
    }

    const filePath = resolve(process.cwd(), music.filePath);

    if (!existsSync(filePath)) {
      throw new NotFoundException('File audio tidak ditemukan.');
    }

    const extension = extname(filePath).toLowerCase();

    const contentTypes: Record<string, string> = {
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.ogg': 'audio/ogg',
    };

    return {
      filePath,
      contentType: contentTypes[extension] ?? 'application/octet-stream',
    };
  }
}
