import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import { resolve } from 'path';
import { compare, hash } from 'bcryptjs';
import { TaskStatus } from '../entities/task.entity';
import { User, UserRole } from '../entities/user.entity';
import { UsersService } from './users.service';
import { SupabaseStorageService } from '../storage/supabase-storage.service';

describe('UsersService', () => {
  let service: UsersService;
  let userRepository: {
    count: jest.Mock;
    find: jest.Mock;
    findOne: jest.Mock;
    save: jest.Mock;
    manager: { transaction: jest.Mock };
  };
  let storageService: {
    upload: jest.Mock;
    download: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    userRepository = {
      count: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      save: jest.fn(),
      manager: { transaction: jest.fn() },
    };
    storageService = {
      upload: jest.fn().mockResolvedValue(undefined),
      download: jest.fn().mockResolvedValue(Buffer.from('photo')),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: userRepository,
        },
        {
          provide: SupabaseStorageService,
          useValue: storageService,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) =>
              key === 'SUPABASE_PROFILE_BUCKET'
                ? 'profile-images'
                : undefined,
            ),
          },
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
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

  it('serves existing profile photos from local uploads', async () => {
    const profilePhoto = 'uploads/profile/photo.png';
    userRepository.findOne.mockResolvedValue({ id: 1, profilePhoto });
    jest.spyOn(fs, 'existsSync').mockReturnValue(true);

    await expect(service.getProfilePhoto(1)).resolves.toEqual({
      storage: 'local',
      filePath: resolve(process.cwd(), profilePhoto),
      contentType: 'image/png',
    });
  });

  it('loads profile photos from private Supabase storage', async () => {
    const profilePhoto = 'profile/1/photo.png';
    userRepository.findOne.mockResolvedValue({
      id: 1,
      profilePhoto,
    });

    await expect(service.getProfilePhoto(1)).resolves.toEqual({
      storage: 'supabase',
      buffer: Buffer.from('photo'),
      contentType: 'image/png',
    });
    expect(storageService.download).toHaveBeenCalledWith(
      profilePhoto,
      'profile-images',
    );
  });

  it('uploads profile photos to Supabase and stores the object key', async () => {
    const user = Object.assign(new User(), { id: 1, profilePhoto: null });
    userRepository.findOne.mockResolvedValue(user);
    userRepository.save.mockImplementation(async (savedUser) => savedUser);
    const file = {
      originalname: 'profile.jpg',
      mimetype: 'image/jpeg',
      buffer: Buffer.from('photo'),
    } as Express.Multer.File;

    const result = await service.updateProfilePhoto(1, file);

    expect(storageService.upload).toHaveBeenCalledWith(
      expect.stringMatching(/^profile\/1\/.+\.jpg$/),
      file,
      'profile-images',
    );
    expect(result.profilePhoto).toMatch(/^profile\/1\/.+\.jpg$/);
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
