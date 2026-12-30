import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { compare, hash } from 'bcryptjs';
import { TaskStatus } from '../entities/task.entity';
import { User, UserRole } from '../entities/user.entity';
import { SupervisorTeam } from '../entities/supervisor-team.entity';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let userRepository: {
    count: jest.Mock;
    find: jest.Mock;
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
    manager: { transaction: jest.Mock };
  };
  let teamRepository: {
    count: jest.Mock;
  };

  beforeEach(async () => {
    userRepository = {
      count: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn((user) => user),
      save: jest.fn(),
      update: jest.fn(),
      manager: { transaction: jest.fn() },
    };
    teamRepository = {
      count: jest.fn().mockResolvedValue(0),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: userRepository,
        },
        {
          provide: getRepositoryToken(SupervisorTeam),
          useValue: teamRepository,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('lists supervisors with only their public contact fields', async () => {
    userRepository.find.mockResolvedValue([]);

    await service.findSupervisors();

    expect(userRepository.find).toHaveBeenCalledWith({
      where: { role: UserRole.SUPERVISOR },
      select: { id: true, name: true, email: true },
      order: { name: 'ASC' },
    });
  });

  it('includes the profile photo path in the admin user list', async () => {
    userRepository.find.mockResolvedValue([]);

    await service.listUsers();

    expect(userRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({ profilePhoto: true }),
      }),
    );
  });

  it('creates an admin-managed account with a hashed password and selected role', async () => {
    const savedUser = {
      id: 8,
      name: 'New Supervisor',
      email: 'supervisor@example.com',
      role: UserRole.SUPERVISOR,
      password: 'hashed-password',
    };
    userRepository.findOne.mockResolvedValue(null);
    userRepository.save.mockResolvedValue(savedUser);

    await expect(
      service.createAdminUser({
        name: ' New Supervisor ',
        email: 'supervisor@example.com',
        password: 'starting-password',
        role: UserRole.SUPERVISOR,
      }),
    ).resolves.toEqual({
      id: 8,
      name: 'New Supervisor',
      email: 'supervisor@example.com',
      role: UserRole.SUPERVISOR,
    });

    const createdUser = userRepository.create.mock.calls[0][0];
    expect(createdUser.name).toBe('New Supervisor');
    expect(createdUser.role).toBe(UserRole.SUPERVISOR);
    expect(await compare('starting-password', createdUser.password)).toBe(true);
    expect(userRepository.save).toHaveBeenCalledWith(createdUser);
  });

  it('rejects admin account creation when the email is already registered', async () => {
    userRepository.findOne.mockResolvedValue({ id: 3 });

    await expect(
      service.createAdminUser({
        name: 'New Member',
        email: 'taken@example.com',
        password: 'starting-password',
      }),
    ).rejects.toThrow('Email sudah terdaftar');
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

  it('prevents demoting a supervisor who still leads a team', async () => {
    userRepository.findOne.mockResolvedValue({
      id: 3,
      role: UserRole.SUPERVISOR,
    });
    teamRepository.count.mockResolvedValue(1);

    await expect(
      service.updateRole(3, UserRole.MEMBER, 1),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('records the last successful login time', async () => {
    userRepository.update.mockResolvedValue({ affected: 1 });

    await service.recordSuccessfulLogin(4);

    expect(userRepository.update).toHaveBeenCalledWith(
      4,
      expect.objectContaining({ lastLoginAt: expect.any(Date) }),
    );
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
