import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

interface ZenQuote {
  q: string;
  a: string;
  h: string;
}

const FALLBACK_MOTIVATIONS = [
  { quote: 'Small steps every day lead to big results.', author: 'FocusFlow' },
  { quote: 'The secret of getting ahead is getting started.', author: 'Mark Twain' },
  { quote: 'Success is the sum of small efforts repeated day in and day out.', author: 'Robert Collier' },
  { quote: 'Great things are done by a series of small things brought together.', author: 'Vincent van Gogh' },
  { quote: 'Do not wait to be perfect. Start, improve, and keep moving.', author: 'FocusFlow' },
];

@Injectable()
export class MotivationsService {
  private cachedDate = '';
  private cachedMotivation: {
    id: number;
    quote: string;
    author: string | null;
  } | null = null;
  private inFlightDate = '';
  private inFlightRequest: Promise<{
    date: string;
    motivation: { id: number; quote: string; author: string | null };
  }> | null = null;

  async getTodayMotivation() {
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

    if (this.cachedDate === today && this.cachedMotivation) {
      return {
        date: today,
        motivation: this.cachedMotivation,
      };
    }

    if (this.inFlightDate === today && this.inFlightRequest) {
      return this.inFlightRequest;
    }

    const request = this.loadMotivationForDate(today, dayNumber);
    this.inFlightDate = today;
    this.inFlightRequest = request;

    try {
      return await request;
    } finally {
      if (this.inFlightRequest === request) {
        this.inFlightDate = '';
        this.inFlightRequest = null;
      }
    }
  }

  private async loadMotivationForDate(today: string, dayNumber: number) {
    let motivation: {
      id: number;
      quote: string;
      author: string | null;
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);

    try {
      const response = await fetch('https://zenquotes.io/api/quotes', {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`ZenQuotes returned HTTP ${response.status}`);
      }

      const quotes = (await response.json()) as ZenQuote[];
      const validQuotes = quotes.filter(
        (quote) => typeof quote.q === 'string' && quote.q.trim().length > 0,
      );

      if (validQuotes.length === 0) {
        throw new Error('ZenQuotes returned no valid quotes');
      }

      const selected = validQuotes[dayNumber % validQuotes.length];
      motivation = {
        id: dayNumber,
        quote: selected.q.trim(),
        author: selected.a?.trim() || 'ZenQuotes',
      };
    } catch (error) {
      console.error('Gagal mengambil motivasi dari ZenQuotes:', error);
      const selected =
        FALLBACK_MOTIVATIONS[dayNumber % FALLBACK_MOTIVATIONS.length];
      motivation = {
        id: dayNumber,
        quote: selected.quote,
        author: selected.author,
      };
    } finally {
      clearTimeout(timeout);
    }

    this.cachedDate = today;
    this.cachedMotivation = motivation;

    return {
      date: today,
      motivation,
    };
  }
}
