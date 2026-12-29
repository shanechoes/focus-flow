import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Music } from '../entities/music.entity';
import { MusicService } from './music.service';
import { SupabaseStorageService } from '../storage/supabase-storage.service';

describe('MusicService', () => {
  let service: MusicService;
  let musicRepository: {
    create: jest.Mock;
    find: jest.Mock;
    findOne: jest.Mock;
    remove: jest.Mock;
    save: jest.Mock;
  };
  let storageService: {
    upload: jest.Mock;
    download: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    musicRepository = {
      create: jest.fn((music) => music),
      find: jest.fn(),
      findOne: jest.fn(),
      remove: jest.fn(),
      save: jest.fn(),
    };
    storageService = {
      upload: jest.fn().mockResolvedValue(undefined),
      download: jest.fn().mockResolvedValue(Buffer.from('audio')),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MusicService,
        {
          provide: getRepositoryToken(Music),
          useValue: musicRepository,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === 'SUPABASE_MUSIC_BUCKET'
                ? 'music-files'
                : undefined,
            ),
          },
        },
        {
          provide: SupabaseStorageService,
          useValue: storageService,
        },
      ],
    }).compile();

    service = module.get<MusicService>(MusicService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('uploads user music to Supabase and saves its object key', async () => {
    musicRepository.save.mockImplementation(async (music) => music);
    const file = {
      originalname: 'focus.mp3',
      mimetype: 'audio/mpeg',
      buffer: Buffer.from('audio'),
    } as Express.Multer.File;

    const result = await service.uploadMusic(9, file);

    expect(storageService.upload).toHaveBeenCalledWith(
      expect.stringMatching(/^music\/9\/.+\.mp3$/),
      file,
      'music-files',
    );
    expect(result.filePath).toMatch(/^music\/9\/.+\.mp3$/);
  });
});
