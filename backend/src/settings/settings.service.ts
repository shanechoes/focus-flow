import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { UserSetting, Theme } from '../entities/user-setting.entity';
import { UpdateThemeDto } from './dto/update-theme.dto';

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(UserSetting)
    private readonly settingsRepository: Repository<UserSetting>,
  ) {}

  private async getOrCreateSettings(
    userId: number,
  ): Promise<UserSetting> {
    let settings = await this.settingsRepository.findOne({
      where: { userId },
    });

    if (!settings) {
      settings = this.settingsRepository.create({
        userId,
        theme: Theme.LIGHT,
      });

      settings = await this.settingsRepository.save(settings);
    }

    return settings;
  }

  async getSettings(userId: number) {
    const settings = await this.getOrCreateSettings(userId);

    return {
      theme: settings.theme,
    };
  }

  async updateTheme(userId: number, dto: UpdateThemeDto) {
    const settings = await this.getOrCreateSettings(userId);

    settings.theme = dto.theme;

    await this.settingsRepository.save(settings);

    return {
      message: 'Tema berhasil diperbarui.',
      settings: {
        theme: settings.theme,
      },
    };
  }
}
