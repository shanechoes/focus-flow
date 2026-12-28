import { Test, TestingModule } from '@nestjs/testing';
import { MusicService } from './music.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Music } from '../entities/music.entity';
import { UserRecentMusic } from '../entities/user-recent-music.entity';
import { UserFavoriteMusic } from '../entities/user-favorite-music.entity';
import { YouTubeSearchCache } from '../entities/youtube-search-cache.entity';
import { ConfigService } from '@nestjs/config';

describe('MusicService', () => {
  let service: MusicService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [MusicService,
        { provide: getRepositoryToken(Music), useValue: {} },
        { provide: getRepositoryToken(UserRecentMusic), useValue: {} },
        { provide: getRepositoryToken(UserFavoriteMusic), useValue: {} },
        { provide: getRepositoryToken(YouTubeSearchCache), useValue: {} },
        { provide: ConfigService, useValue: {} },
      ],
    }).compile();

    service = module.get<MusicService>(MusicService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
