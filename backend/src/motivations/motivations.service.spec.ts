import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { Motivation } from '../entities/motivation.entity';
import { MotivationsService } from './motivations.service';

describe('MotivationsService', () => {
  let service: MotivationsService;
  let findMotivations: jest.Mock;

  const motivations: Motivation[] = [1, 2, 3].map((id) => ({
    id,
    quote: `Quote ${id}`,
    author: null,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
  }));

  beforeEach(async () => {
    findMotivations = jest.fn().mockResolvedValue(motivations);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MotivationsService,
        {
          provide: getRepositoryToken(Motivation),
          useValue: { find: findMotivations },
        },
      ],
    }).compile();

    service = module.get<MotivationsService>(MotivationsService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns the same motivation for every refresh on the same Jakarta date', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-08T03:00:00Z'));

    const firstResult = await service.getTodayMotivation();
    const refreshedResult = await service.getTodayMotivation();

    expect(firstResult).toEqual({
      date: '2026-12-08',
      motivation: { id: 3, quote: 'Quote 3', author: null },
    });
    expect(refreshedResult).toEqual(firstResult);
    expect(findMotivations).toHaveBeenCalledWith({
      where: { isActive: true },
      order: { id: 'ASC' },
    });
  });

  it('changes motivation at Jakarta midnight and wraps using the active count', async () => {
    jest.useFakeTimers();

    jest.setSystemTime(new Date('2026-12-07T16:59:59Z'));
    const beforeMidnight = await service.getTodayMotivation();

    jest.setSystemTime(new Date('2026-12-07T17:00:00Z'));
    const afterMidnight = await service.getTodayMotivation();

    jest.setSystemTime(new Date('2026-12-08T17:00:00Z'));
    const afterFullCycle = await service.getTodayMotivation();

    expect(beforeMidnight).toEqual({
      date: '2026-12-07',
      motivation: { id: 2, quote: 'Quote 2', author: null },
    });
    expect(afterMidnight).toEqual({
      date: '2026-12-08',
      motivation: { id: 3, quote: 'Quote 3', author: null },
    });
    expect(afterFullCycle).toEqual({
      date: '2026-12-09',
      motivation: { id: 1, quote: 'Quote 1', author: null },
    });
  });

  it('throws NotFoundException when there are no active motivations', async () => {
    findMotivations.mockResolvedValue([]);

    await expect(service.getTodayMotivation()).rejects.toThrow(
      NotFoundException,
    );
  });
});
