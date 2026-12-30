import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { MusicService } from './music.service';
import { Music } from '../entities/music.entity';
import { UserRecentMusic } from '../entities/user-recent-music.entity';
import { UserFavoriteMusic } from '../entities/user-favorite-music.entity';
import { YouTubeSearchCache } from '../entities/youtube-search-cache.entity';
import { MusicPlaybackEvent } from '../entities/music-playback-event.entity';
import { RecommendedPlaylist } from '../entities/recommended-playlist.entity';
import { RecommendedPlaylistTrack } from '../entities/recommended-playlist-track.entity';

describe('MusicService', () => {
  let service: MusicService;
  const transactionManager = {
    create: jest.fn((_entity: unknown, values: Record<string, unknown>) => values),
    save: jest.fn(async (entity: unknown, value: Record<string, unknown>) =>
      entity === RecommendedPlaylist ? { id: 12, ...value } : value,
    ),
    findOne: jest.fn(),
    delete: jest.fn(),
  };
  const dataSource = {
    transaction: jest.fn(
      (callback: (manager: typeof transactionManager) => Promise<unknown>) =>
        callback(transactionManager),
    ),
  };
  const musicRepository = {
    findOne: jest.fn(),
  };
  const playlistTrackRepository = {
    findOne: jest.fn(),
  };
  const playbackEventRepository = {
    create: jest.fn((event) => event),
    save: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    musicRepository.findOne.mockReset();
    playlistTrackRepository.findOne.mockReset();
    playbackEventRepository.create.mockImplementation((event) => event);
    playbackEventRepository.save.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
      MusicService,
      { provide: getRepositoryToken(Music), useValue: musicRepository },
      { provide: getRepositoryToken(UserRecentMusic), useValue: {} },
      { provide: getRepositoryToken(UserFavoriteMusic), useValue: {} },
      { provide: getRepositoryToken(YouTubeSearchCache), useValue: {} },
      { provide: getRepositoryToken(RecommendedPlaylist), useValue: {} },
      {
        provide: getRepositoryToken(RecommendedPlaylistTrack),
        useValue: playlistTrackRepository,
      },
      {
        provide: getRepositoryToken(MusicPlaybackEvent),
        useValue: playbackEventRepository,
      },
      {
        provide: DataSource,
        useValue: dataSource,
      },
      { provide: ConfigService, useValue: {} },
    ],
  }).compile();

    service = module.get<MusicService>(MusicService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates a playlist with the selected YouTube tracks in order', async () => {
    const result = await service.createPlaylist({
      name: 'Deep Focus',
      description: 'Quiet songs for focus',
      tracks: [
        {
          videoId: 'abcdefghijk',
          title: 'Focus Track',
          channelTitle: 'Focus Channel',
          thumbnail: 'https://example.com/thumbnail.jpg',
        },
      ],
    });

    expect(result.name).toBe('Deep Focus');
    expect(result.tracks).toEqual([
      expect.objectContaining({
        playlistId: 12,
        videoId: 'abcdefghijk',
        position: 0,
      }),
    ]);
  });

  it('rejects a playlist with no selected tracks', async () => {
    await expect(
      service.createPlaylist({
        name: 'Empty playlist',
        tracks: [],
      }),
    ).rejects.toThrow('Playlist harus memiliki minimal satu lagu.');
  });

  it('rejects duplicate tracks in one playlist', async () => {
    const track = {
      videoId: 'abcdefghijk',
      title: 'Focus Track',
      channelTitle: 'Focus Channel',
    };

    await expect(
      service.createPlaylist({
        name: 'Deep Focus',
        tracks: [track, track],
      }),
    ).rejects.toThrow('Lagu yang sama tidak boleh ditambahkan dua kali.');
  });

  it('records canonical playlist track details after a completed YouTube playback', async () => {
    playlistTrackRepository.findOne.mockResolvedValue({
      title: 'Verified track',
      channelTitle: 'Verified channel',
      playlist: { name: 'Verified playlist' },
    });

    await service.recordCompletedPlayback(4, {
      type: 'youtube',
      videoId: 'abcdefghijk',
      title: 'Untrusted title',
      playlistId: 12,
    });

    expect(playbackEventRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 4,
        videoId: 'abcdefghijk',
        trackTitle: 'Verified track',
        artist: 'Verified channel',
        playlistName: 'Verified playlist',
      }),
    );
    expect(playbackEventRepository.save).toHaveBeenCalled();
  });

  it('rejects completed playback reports for another user’s uploaded music', async () => {
    musicRepository.findOne.mockResolvedValue({
      id: 9,
      userId: 5,
      title: 'Private upload',
      musicType: 'Uploaded',
    });

    await expect(
      service.recordCompletedPlayback(4, {
        type: 'local',
        musicId: 9,
        title: 'Forged title',
      }),
    ).rejects.toThrow('Kamu tidak memiliki akses ke musik ini.');
    expect(playbackEventRepository.save).not.toHaveBeenCalled();
  });
});
