import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { compare, hash } from 'bcryptjs';
import { User } from '../entities/user.entity';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let userRepository: {
    findOne: jest.Mock;
    save: jest.Mock;
  };

  beforeEach(async () => {
    userRepository = {
      findOne: jest.fn(),
      save: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: userRepository,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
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
});
