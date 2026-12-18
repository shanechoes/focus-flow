import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '../entities/user.entity';
import { UnauthorizedException } from '@nestjs/common';
import { hash } from 'bcryptjs';

describe('AuthService', () => {
  let service: AuthService;
  let usersService: { findByEmail: jest.Mock };
  let jwtService: { signAsync: jest.Mock };

  beforeEach(async () => {
    usersService = { findByEmail: jest.fn() };
    jwtService = { signAsync: jest.fn().mockResolvedValue('signed-token') };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('refuses login for a deactivated account', async () => {
    usersService.findByEmail.mockResolvedValue({
      id: 2,
      email: 'inactive@example.com',
      password: await hash('correct-password', 10),
      isActive: false,
    });

    await expect(
      service.login({
        email: 'inactive@example.com',
        password: 'correct-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(jwtService.signAsync).not.toHaveBeenCalled();
  });

  it('issues a token for an active account with a valid password', async () => {
    usersService.findByEmail.mockResolvedValue({
      id: 3,
      name: 'Active member',
      email: 'active@example.com',
      password: await hash('correct-password', 10),
      role: UserRole.MEMBER,
      isActive: true,
    });

    await expect(
      service.login({
        email: 'active@example.com',
        password: 'correct-password',
      }),
    ).resolves.toMatchObject({
      access_token: 'signed-token',
      user: { id: 3, role: UserRole.MEMBER },
    });
  });
});
