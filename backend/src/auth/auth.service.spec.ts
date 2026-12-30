import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { hash } from 'bcryptjs';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';

describe('AuthService', () => {
  let service: AuthService;
  const usersService = {
    findByEmail: jest.fn(),
    recordSuccessfulLogin: jest.fn(),
  };
  const jwtService = {
    signAsync: jest.fn().mockResolvedValue('test-token'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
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

  it('records login activity only after valid credentials', async () => {
    usersService.findByEmail.mockResolvedValue({
      id: 7,
      name: 'Active user',
      email: 'active@example.com',
      role: 'Member',
      password: await hash('correct-password', 10),
    });

    await service.login({
      email: 'active@example.com',
      password: 'correct-password',
    });

    expect(usersService.recordSuccessfulLogin).toHaveBeenCalledWith(7);
    expect(jwtService.signAsync).toHaveBeenCalled();
  });
});
