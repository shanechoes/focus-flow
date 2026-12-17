import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Motivation } from '../entities/motivation.entity';

@Injectable()
export class MotivationsService {
  constructor(
    @InjectRepository(Motivation)
    private readonly motivationRepository: Repository<Motivation>,
  ) {}

  async getTodayMotivation() {
    const motivations = await this.motivationRepository.find({
      where: {
        isActive: true,
      },
      order: {
        id: 'ASC',
      },
    });

    if (motivations.length === 0) {
      throw new NotFoundException(
        'Belum ada motivasi yang tersedia.',
      );
    }

    // Mengambil tanggal berdasarkan zona waktu Indonesia
    const dateParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());

    const dateValues = Object.fromEntries(
      dateParts.map((part) => [part.type, part.value]),
    );

    const today = `${dateValues.year}-${dateValues.month}-${dateValues.day}`;

    // Mengubah tanggal menjadi angka hari
    const [year, month, day] = today.split('-').map(Number);

    const dayNumber = Math.floor(
      Date.UTC(year, month - 1, day) / 86400000,
    );

    // Menentukan motivasi berdasarkan tanggal
    const index = dayNumber % motivations.length;

    const motivation = motivations[index];

    return {
      date: today,
      motivation: {
        id: motivation.id,
        quote: motivation.quote,
        author: motivation.author,
      },
    };
  }
}
