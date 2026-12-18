import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { compare, hash } from 'bcryptjs';
import { TaskStatus } from '../entities/task.entity';
import { User, UserRole } from '../entities/user.entity';
import { AdminAuditService } from '../admin/admin-audit.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let adminAuditService: { record: jest.Mock };
  let userRepository: {
    count: jest.Mock;
    find: jest.Mock;
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    manager: { transaction: jest.Mock };
  };

  beforeEach(async () => {
    adminAuditService = {
      record: jest.fn().mockResolvedValue(undefined),
    };
    userRepository = {
      count: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn((user) => user),
      save: jest.fn(),
      manager: { transaction: jest.fn() },
    };
    userRepository.manager.transaction.mockImplementation(
      async (callback) =>
        callback({
          getRepository: jest.fn(() => userRepository),
        }),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: userRepository,
        },
        { provide: AdminAuditService, useValue: adminAuditService },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('includes the profile photo path in the admin user list', async () => {
    userRepository.find.mockResolvedValue([]);

    await service.listUsers();

    expect(userRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          profilePhoto: true,
          isActive: true,
        }),
      }),
    );
  });

  it('creates an admin-managed account with a hashed password and assigned role', async () => {
    const createdUser = {
      id: 8,
      name: 'New supervisor',
      email: 'supervisor@example.com',
      password: 'hashed-password',
      role: UserRole.SUPERVISOR,
      isActive: true,
      profilePhoto: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    userRepository.findOne.mockResolvedValue(null);
    userRepository.save.mockResolvedValue(createdUser);

    const result = await service.createManagedUser({
      name: '  New supervisor  ',
      email: 'supervisor@example.com',
      password: 'strong-password',
      role: UserRole.SUPERVISOR,
    }, 1);

    expect(userRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'New supervisor',
        email: 'supervisor@example.com',
        role: UserRole.SUPERVISOR,
      }),
    );
    const password = userRepository.create.mock.calls[0][0].password;
    expect(await compare('strong-password', password)).toBe(true);
    expect(result.user).not.toHaveProperty('password');
    expect(result.user).toMatchObject({
      id: 8,
      role: UserRole.SUPERVISOR,
    });
    expect(adminAuditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 1,
        action: 'user.created',
        targetId: 8,
      }),
      expect.any(Object),
    );
  });

  it('rejects an admin-managed account when the email is already registered', async () => {
    userRepository.findOne.mockResolvedValue({ id: 2 });

    await expect(
      service.createManagedUser({
        name: 'Existing user',
        email: 'existing@example.com',
        password: 'strong-password',
        role: UserRole.MEMBER,
      }, 1),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('updates the profile name and email', async () => {
    const user = {
      id: 1,
      name: 'Old name',
      email: 'old@example.com',
      role: UserRole.MEMBER,
      profilePhoto: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    userRepository.findOne
      .mockResolvedValueOnce(user)
      .mockResolvedValueOnce(user);
    userRepository.save.mockImplementation(async (savedUser) => savedUser);

    const result = await service.updateProfile(
      1,
      '  New name  ',
      '  new@example.com  ',
    );

    expect(user.name).toBe('New name');
    expect(user.email).toBe('new@example.com');
    expect(result.user).toMatchObject({
      id: 1,
      name: 'New name',
      email: 'new@example.com',
      role: UserRole.MEMBER,
    });
  });

  it('rejects an email already used by another account', async () => {
    userRepository.findOne
      .mockResolvedValueOnce({ id: 1, name: 'Member' })
      .mockResolvedValueOnce({ id: 2 });

    await expect(
      service.updateProfile(1, 'Member', 'taken@example.com'),
    ).rejects.toThrow('Email sudah digunakan pengguna lain.');
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('rejects a password change when the current password is incorrect', async () => {
    userRepository.findOne.mockResolvedValue({
      id: 1,
      password: await hash('current-password', 10),
    });

    await expect(
      service.updatePassword(1, 'incorrect-password', 'new-password'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('stores the new password as a hash after verifying the current password', async () => {
    const user = {
      id: 1,
      password: await hash('current-password', 10),
    };
    userRepository.findOne.mockResolvedValue(user);
    userRepository.save.mockImplementation(async (savedUser) => savedUser);

    await service.updatePassword(1, 'current-password', 'new-password');

    expect(await compare('new-password', user.password)).toBe(true);
    expect(userRepository.save).toHaveBeenCalledWith(user);
  });

  it('prevents the last admin from demoting themselves', async () => {
    userRepository.findOne.mockResolvedValue({
      id: 1,
      role: UserRole.ADMIN,
    });
    userRepository.count.mockResolvedValue(1);

    await expect(
      service.updateRole(1, UserRole.MEMBER, 1),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userRepository.count).toHaveBeenCalledWith({
      where: { role: UserRole.ADMIN, isActive: true },
    });
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('allows an admin to promote a member', async () => {
    const member = {
      id: 2,
      name: 'Member',
      email: 'member@example.com',
      role: UserRole.MEMBER,
    };
    userRepository.findOne.mockResolvedValue(member);
    userRepository.save.mockImplementation(async (user) => user);

    await expect(
      service.updateRole(2, UserRole.SUPERVISOR, 1),
    ).resolves.toEqual({
      id: 2,
      name: 'Member',
      email: 'member@example.com',
      role: UserRole.SUPERVISOR,
    });
  });

  it('deactivates an account and records the admin action', async () => {
    const user = {
      id: 2,
      name: 'Member',
      email: 'member@example.com',
      role: UserRole.MEMBER,
      isActive: true,
    };
    userRepository.findOne.mockResolvedValue(user);
    userRepository.save.mockImplementation(async (savedUser) => savedUser);

    await expect(
      service.updateActiveStatus(2, false, 1),
    ).resolves.toMatchObject({ id: 2, isActive: false });
    expect(userRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: false }),
    );
    expect(adminAuditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 1,
        action: 'user.deactivated',
        targetId: 2,
      }),
      expect.any(Object),
    );
  });

  it('prevents an admin from deactivating their own account', async () => {
    userRepository.findOne.mockResolvedValue({
      id: 1,
      role: UserRole.ADMIN,
      isActive: true,
    });

    await expect(
      service.updateActiveStatus(1, false, 1),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('prevents deactivating the last active admin', async () => {
    userRepository.findOne.mockResolvedValue({
      id: 2,
      role: UserRole.ADMIN,
      isActive: true,
    });
    userRepository.count.mockResolvedValue(1);

    await expect(
      service.updateActiveStatus(2, false, 1),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('imports guest tasks into the new account in the registration transaction', async () => {
    const newUser = {
      id: 7,
      name: 'New user',
      email: 'new@example.com',
      password: 'hashed-password',
      role: UserRole.MEMBER,
    };
    const transactionalUsers = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((user) => user),
      save: jest.fn().mockResolvedValue(newUser),
    };
    const transactionalTasks = {
      create: jest.fn((task) => task),
      save: jest.fn(async (tasks) => tasks),
    };
    const manager = {
      getRepository: jest.fn((entity) =>
        entity === User ? transactionalUsers : transactionalTasks,
      ),
    };
    userRepository.manager.transaction.mockImplementation(
      async (callback) => callback(manager),
    );

    const result = await service.register({
      name: 'New user',
      email: 'new@example.com',
      password: 'strong-password',
      guestTasks: [
        {
          title: 'Guest task',
          status: TaskStatus.PENDING,
        },
      ],
    });

    expect(transactionalTasks.save).toHaveBeenCalledWith([
      expect.objectContaining({
        title: 'Guest task',
        userId: 7,
        supervisorId: null,
        status: TaskStatus.PENDING,
      }),
    ]);
    expect(result.user).toMatchObject({
      id: 7,
      role: UserRole.MEMBER,
    });
  });
});
