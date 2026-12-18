import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { hash } from 'bcryptjs';
import nodemailer from 'nodemailer';
import { Repository } from 'typeorm';
import { AdminAuditService } from '../admin/admin-audit.service';
import { User } from '../entities/user.entity';

const RESET_TOKEN_LIFETIME_MS = 60 * 60 * 1000;
const REQUEST_ACCEPTED_MESSAGE =
  'Jika email terdaftar, tautan reset password akan dikirim.';

interface MailConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  secure: boolean;
}

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly configService: ConfigService,
    private readonly adminAuditService: AdminAuditService,
  ) {}

  async requestReset(email: string) {
    const mailConfig = this.getMailConfig();
    const frontendUrl = this.getFrontendUrl();
    const user = await this.userRepository.findOne({
      where: { email: email.trim() },
      select: {
        id: true,
        email: true,
        isActive: true,
        passwordResetTokenHash: true,
        passwordResetExpiresAt: true,
      },
    });

    if (!user || !user.isActive) {
      return { message: REQUEST_ACCEPTED_MESSAGE };
    }

    await this.sendResetEmail(user, false, mailConfig, frontendUrl);

    return { message: REQUEST_ACCEPTED_MESSAGE };
  }

  async requestAdminReset(userId: number, actorUserId: number) {
    const mailConfig = this.getMailConfig();
    const frontendUrl = this.getFrontendUrl();
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        isActive: true,
        passwordResetTokenHash: true,
        passwordResetExpiresAt: true,
        passwordResetRequiresApproval: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }
    if (!user.isActive) {
      throw new BadRequestException(
        'Akun nonaktif. Aktifkan akun sebelum meminta reset password.',
      );
    }

    await this.sendResetEmail(user, true, mailConfig, frontendUrl);
    await this.adminAuditService.record({
      actorUserId,
      action: 'user.password_reset_requested',
      targetType: 'user',
      targetId: user.id,
      details: { email: user.email },
    });

    return {
      message: `Permintaan persetujuan reset dikirim ke ${user.email}.`,
    };
  }

  async completeReset(
    token: string,
    newPassword: string,
    approved = false,
  ) {
    const tokenHash = this.hashToken(token);
    const user = await this.userRepository.findOne({
      where: { passwordResetTokenHash: tokenHash },
      select: {
        id: true,
        password: true,
        isActive: true,
        passwordResetTokenHash: true,
        passwordResetExpiresAt: true,
        passwordResetRequiresApproval: true,
      },
    });

    if (
      !user ||
      !user.isActive ||
      !user.passwordResetExpiresAt ||
      user.passwordResetExpiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException(
        'Tautan reset password tidak valid atau sudah kedaluwarsa.',
      );
    }

    if (user.passwordResetRequiresApproval && !approved) {
      throw new BadRequestException(
        'Anda harus menyetujui permintaan reset password terlebih dahulu.',
      );
    }

    user.password = await hash(newPassword, 10);
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    user.passwordResetRequiresApproval = false;
    await this.userRepository.save(user);

    return { message: 'Password berhasil diperbarui. Silakan masuk kembali.' };
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private async sendResetEmail(
    user: User,
    requiresApproval: boolean,
    mailConfig: MailConfig,
    frontendUrl: URL,
  ) {
    const token = randomBytes(32).toString('hex');
    user.passwordResetTokenHash = this.hashToken(token);
    user.passwordResetExpiresAt = new Date(
      Date.now() + RESET_TOKEN_LIFETIME_MS,
    );
    user.passwordResetRequiresApproval = requiresApproval;
    await this.userRepository.save(user);

    const resetUrl = new URL('/reset-password', frontendUrl);
    resetUrl.searchParams.set('token', token);
    if (requiresApproval) {
      resetUrl.searchParams.set('approval', 'required');
    }

    try {
      const transporter = nodemailer.createTransport({
        host: mailConfig.host,
        port: mailConfig.port,
        secure: mailConfig.secure,
        auth: {
          user: mailConfig.user,
          pass: mailConfig.pass,
        },
      });

      await transporter.sendMail({
        from: mailConfig.from,
        to: user.email,
        subject: requiresApproval
          ? 'Persetujuan reset password VeloTask'
          : 'Reset password VeloTask',
        text: requiresApproval
          ? [
              'Administrator VeloTask meminta persetujuan untuk mereset password akun Anda.',
              '',
              `Jika Anda setuju, buka tautan ini untuk menyetujui permintaan dan membuat password baru (berlaku 1 jam): ${resetUrl.toString()}`,
              '',
              'Password tidak akan berubah sampai Anda menyetujui dan membuat password baru. Abaikan email ini jika Anda tidak setuju.',
            ].join('\n')
          : [
              'Kami menerima permintaan untuk mereset password akun VeloTask Anda.',
              '',
              `Buka tautan ini untuk membuat password baru (berlaku 1 jam): ${resetUrl.toString()}`,
              '',
              'Jika Anda tidak meminta reset password, abaikan email ini.',
            ].join('\n'),
      });
    } catch (error) {
      this.logger.error(
        'Gagal mengirim email reset password.',
        error instanceof Error ? error.stack : String(error),
      );
      user.passwordResetTokenHash = null;
      user.passwordResetExpiresAt = null;
      user.passwordResetRequiresApproval = false;
      await this.userRepository.save(user);
      throw new ServiceUnavailableException(
        'Email pemulihan tidak dapat dikirim saat ini. Silakan coba lagi nanti.',
      );
    }
  }

  private getMailConfig() {
    const host = this.configService.get<string>('SMTP_HOST');
    const port = Number(this.configService.get<string>('SMTP_PORT') ?? 587);
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');
    const from = this.configService.get<string>('SMTP_FROM') || user;
    const secureSetting = this.configService.get<string>('SMTP_SECURE');

    if (!host || !user || !pass || !from || !Number.isInteger(port) || port < 1) {
      throw new ServiceUnavailableException(
        'Layanan email belum dikonfigurasi. Atur SMTP_HOST, SMTP_PORT, SMTP_USER, dan SMTP_PASS.',
      );
    }

    return {
      host,
      port,
      user,
      pass,
      from,
      secure:
        secureSetting === undefined
          ? port === 465
          : secureSetting.toLowerCase() === 'true',
    };
  }

  private getFrontendUrl() {
    const configuredUrl = this.configService.get<string>('FRONTEND_URL');

    if (!configuredUrl) {
      throw new InternalServerErrorException(
        'FRONTEND_URL belum dikonfigurasi untuk membuat tautan reset password.',
      );
    }

    let frontendUrl: URL;
    try {
      frontendUrl = new URL(configuredUrl);
    } catch {
      throw new InternalServerErrorException(
        'FRONTEND_URL bukan URL yang valid.',
      );
    }

    if (!['http:', 'https:'].includes(frontendUrl.protocol)) {
      throw new InternalServerErrorException(
        'FRONTEND_URL harus menggunakan HTTP atau HTTPS.',
      );
    }

    return frontendUrl;
  }
}
