import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';

import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @ApiOperation({
    summary: 'Login dan memperoleh token JWT',
    description: 'Endpoint POST /auth/login.',
  })
  @ApiResponse({
    status: 201,
    description: 'Login berhasil dan mengembalikan JWT.',
    schema: {
      type: 'object',
      example: {
        message: 'Login berhasil',
        access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        user: {
          id: 12,
          name: 'Sari Putri',
          email: 'sari@example.com',
          role: 'Member',
        },
      },
    },
  })
  @Post('login')
  async login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Membaca identitas dari token JWT',
    description: 'Endpoint GET /auth/profile.',
  })
  @ApiResponse({
    status: 200,
    description: 'Identitas pengguna dari JWT yang valid.',
    schema: {
      type: 'object',
      example: { userId: 12, email: 'sari@example.com', role: 'Member' },
    },
  })
  @Get('profile')
  getProfile(@Request() req: any) {
    return req.user;
  }
}
