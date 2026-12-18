import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AdminAuditLog } from '../entities/admin-audit-log.entity';
import { AdminAuditService } from './admin-audit.service';

describe('AdminAuditService', () => {
  let service: AdminAuditService;
  let auditRepository: {
    create: jest.Mock;
    createQueryBuilder: jest.Mock;
    save: jest.Mock;
  };
  let queryBuilder: {
    addSelect: jest.Mock;
    getManyAndCount: jest.Mock;
    leftJoin: jest.Mock;
    orderBy: jest.Mock;
    skip: jest.Mock;
    take: jest.Mock;
  };

  beforeEach(async () => {
    queryBuilder = {
      addSelect: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      leftJoin: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
    };
    auditRepository = {
      create: jest.fn((record) => record),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      save: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminAuditService,
        {
          provide: getRepositoryToken(AdminAuditLog),
          useValue: auditRepository,
        },
      ],
    }).compile();

    service = module.get<AdminAuditService>(AdminAuditService);
  });

  it('records an admin action with normalized optional fields', async () => {
    await service.record({
      actorUserId: 7,
      action: 'user.deactivated',
      targetType: 'user',
      targetId: 11,
      details: { email: 'member@example.com' },
    });

    expect(auditRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 7,
        action: 'user.deactivated',
        targetId: 11,
        details: { email: 'member@example.com' },
      }),
    );
  });

  it('returns a paginated, newest-first audit list', async () => {
    await expect(service.list({ page: 2, limit: 10 })).resolves.toEqual({
      data: [],
      total: 0,
      page: 2,
      limit: 10,
    });

    expect(queryBuilder.skip).toHaveBeenCalledWith(10);
    expect(queryBuilder.take).toHaveBeenCalledWith(10);
    expect(queryBuilder.orderBy).toHaveBeenCalledWith(
      'audit.createdAt',
      'DESC',
    );
  });
});
