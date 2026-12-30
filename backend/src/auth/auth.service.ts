import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcryptjs';

import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async login(loginDto: LoginDto) {
    const { email, password } = loginDto;

    // 1. Cari pengguna berdasarkan email
    const user = await this.usersService.findByEmail(email);

    // 2. Jika email tidak ditemukan
    if (!user) {
      throw new UnauthorizedException(
        'Email atau password salah',
      );
    }

    // 3. Bandingkan password dengan hash di database
    const passwordValid = await compare(
      password,
      user.password,
    );

    // 4. Jika password tidak cocok
    if (!passwordValid) {
      throw new UnauthorizedException(
        'Email atau password salah',
      );
    }

    await this.usersService.recordSuccessfulLogin(user.id);

    // 5. Buat payload JWT
    const payload = {
      sub: user.id,
      email: user.email,
    };

    // 6. Buat token
    const accessToken = await this.jwtService.signAsync(
      payload,
    );

    // 7. Kirim hasil login
    return {
      message: 'Login berhasil',
      access_token: accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }
}