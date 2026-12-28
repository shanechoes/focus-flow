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
import { Controller, Get, Patch, Body, Req, UseGuards } from '@nestjs/common';

import { SettingsService } from './settings.service';
import { UpdateThemeDto } from './dto/update-theme.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface AuthenticatedRequest {
  user: {
    userId: number;
    email: string;
  };
}

@ApiTags('settings')
@ApiBearerAuth()
@Controller('settings')
@UseGuards(JwtAuthGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @ApiOperation({
    summary: 'Melihat tema tampilan',
    description: 'Endpoint GET /settings.',
  })
  @ApiResponse({
    status: 200,
    description: 'Tema pengguna saat ini.',
    schema: { type: 'object', example: { theme: 'Dark' } },
  })
  @Get()
  async getSettings(@Req() req: AuthenticatedRequest) {
    return this.settingsService.getSettings(req.user.userId);
  }

  @ApiOperation({
    summary: 'Memperbarui tema tampilan',
    description: 'Endpoint PATCH /settings.',
  })
  @ApiResponse({
    status: 200,
    description: 'Pesan hasil dan tema yang tersimpan.',
    schema: {
      type: 'object',
      example: {
        message: 'Tema berhasil diperbarui.',
        settings: { theme: 'Dark' },
      },
    },
  })
  @Patch()
  async updateTheme(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateThemeDto,
  ) {
    return this.settingsService.updateTheme(req.user.userId, dto);
  }
}
