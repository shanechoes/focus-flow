import { MotivationsService } from './motivations.service';

describe('MotivationsService', () => {
  let service: MotivationsService;

  beforeEach(() => {
    service = new MotivationsService();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns the same external motivation for every refresh on the same Jakarta date', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-08T03:00:00Z'));

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        { q: 'Quote 1', a: 'Author 1', h: '' },
        { q: 'Quote 2', a: 'Author 2', h: '' },
        { q: 'Quote 3', a: 'Author 3', h: '' },
      ],
    } as unknown as Response);

    const firstResult = await service.getTodayMotivation();
    const refreshedResult = await service.getTodayMotivation();

    expect(firstResult).toEqual({
      date: '2026-12-08',
      motivation: { id: 20796, quote: 'Quote 1', author: 'Author 1' },
    });
    expect(refreshedResult).toEqual(firstResult);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('changes motivation at Jakarta midnight and wraps using the active count', async () => {
    jest.useFakeTimers();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        { q: 'Quote 1', a: 'Author 1', h: '' },
        { q: 'Quote 2', a: 'Author 2', h: '' },
        { q: 'Quote 3', a: 'Author 3', h: '' },
      ],
    } as unknown as Response);

    jest.setSystemTime(new Date('2026-12-07T16:59:59Z'));
    const beforeMidnight = await service.getTodayMotivation();

    jest.setSystemTime(new Date('2026-12-07T17:00:00Z'));
    const afterMidnight = await service.getTodayMotivation();

    jest.setSystemTime(new Date('2026-12-08T17:00:00Z'));
    const afterFullCycle = await service.getTodayMotivation();

    expect(beforeMidnight).toEqual({
      date: '2026-12-07',
      motivation: { id: 20795, quote: 'Quote 3', author: 'Author 3' },
    });
    expect(afterMidnight).toEqual({
      date: '2026-12-08',
      motivation: { id: 20796, quote: 'Quote 1', author: 'Author 1' },
    });
    expect(afterFullCycle).toEqual({
      date: '2026-12-09',
      motivation: { id: 20797, quote: 'Quote 2', author: 'Author 2' },
    });
  });

  it('uses a built-in fallback when ZenQuotes is unavailable', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-08T03:00:00Z'));
    global.fetch = jest.fn().mockRejectedValue(new Error('network unavailable'));

    const result = await service.getTodayMotivation();

    expect(result.date).toBe('2026-12-08');
    expect(result.motivation.quote).not.toBe('');
    expect(result.motivation.author).not.toBeNull();
  });
});
