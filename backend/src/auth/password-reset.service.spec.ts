import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { compare, hash } from 'bcryptjs';
import { createHash } from 'crypto';
import nodemailer from 'nodemailer';
import { User } from '../entities/user.entity';
import { AdminAuditService } from '../admin/admin-audit.service';
import { PasswordResetService } from './password-reset.service';

describe('PasswordResetService', () => {
  let service: PasswordResetService;
  let userRepository: {
    findOne: jest.Mock;
    save: jest.Mock;
  };
  let adminAuditService: { record: jest.Mock };
  let configValues: Record<string, string>;

  beforeEach(async () => {
    userRepository = {
      findOne: jest.fn(),
      save: jest.fn(async (user) => user),
    };
    adminAuditService = {
      record: jest.fn().mockResolvedValue(undefined),
    };
    configValues = {
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '587',
      SMTP_USER: 'mailer@example.com',
      SMTP_PASS: 'smtp-password',
      FRONTEND_URL: 'http://localhost:5173',
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PasswordResetService,
        {
          provide: getRepositoryToken(User),
          useValue: userRepository,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => configValues[key]),
          },
        },
        { provide: AdminAuditService, useValue: adminAuditService },
      ],
    }).compile();

    service = module.get<PasswordResetService>(PasswordResetService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns the same response when the requested email is not registered', async () => {
    userRepository.findOne.mockResolvedValue(null);

    await expect(service.requestReset('unknown@example.com')).resolves.toEqual({
      message: 'Jika email terdaftar, tautan reset password akan dikirim.',
    });
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('emails a single-use token while storing only its hash', async () => {
    const user = {
      id: 5,
      email: 'member@example.com',
      isActive: true,
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
      passwordResetRequiresApproval: false,
    };
    userRepository.findOne.mockResolvedValue(user);

    const transporter = nodemailer.createTransport({ jsonTransport: true });
    const sendMailSpy = jest.spyOn(transporter, 'sendMail');
    jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue(transporter);

    await service.requestReset(user.email);

    expect(sendMailSpy).toHaveBeenCalledTimes(1);
    const email = sendMailSpy.mock.calls[0][0];
    const emailText =
      typeof email.text === 'string'
        ? email.text
        : Buffer.isBuffer(email.text)
          ? email.text.toString()
          : '';
    const token = emailText.match(/token=([a-f0-9]{64})/)?.[1];
    expect(token).toBeDefined();
    if (!token) {
      throw new Error('Reset email did not contain a token.');
    }
    expect(user.passwordResetTokenHash).toBe(
      createHash('sha256').update(token).digest('hex'),
    );
    expect(user.passwordResetTokenHash).not.toBe(token);
    expect(user.passwordResetExpiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('sends an admin reset request that requires user approval', async () => {
    const user = {
      id: 5,
      email: 'member@example.com',
      isActive: true,
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
      passwordResetRequiresApproval: false,
    };
    userRepository.findOne.mockResolvedValue(user);

    const transporter = nodemailer.createTransport({ jsonTransport: true });
    const sendMailSpy = jest.spyOn(transporter, 'sendMail');
    jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue(transporter);

    await expect(service.requestAdminReset(user.id, 1)).resolves.toEqual({
      message: `Permintaan persetujuan reset dikirim ke ${user.email}.`,
    });

    expect(user.passwordResetRequiresApproval).toBe(true);
    expect(adminAuditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 1,
        action: 'user.password_reset_requested',
        targetId: user.id,
      }),
    );
    expect(sendMailSpy).toHaveBeenCalledTimes(1);
    const email = sendMailSpy.mock.calls[0][0];
    expect(email.subject).toBe('Persetujuan reset password VeloTask');
    expect(email.text).toContain('approval=required');
  });

  it('clears the reset token and reports an error when email delivery fails', async () => {
    const user = {
      id: 5,
      email: 'member@example.com',
      isActive: true,
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
      passwordResetRequiresApproval: false,
    };
    userRepository.findOne.mockResolvedValue(user);

    const transporter = nodemailer.createTransport({ jsonTransport: true });
    jest
      .spyOn(transporter, 'sendMail')
      .mockRejectedValue(new Error('SMTP unavailable'));
    jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue(transporter);

    await expect(service.requestReset(user.email)).rejects.toThrow(
      'Email pemulihan tidak dapat dikirim saat ini. Silakan coba lagi nanti.',
    );
    expect(user.passwordResetTokenHash).toBeNull();
    expect(user.passwordResetExpiresAt).toBeNull();
    expect(user.passwordResetRequiresApproval).toBe(false);
    expect(userRepository.save).toHaveBeenCalledTimes(2);
  });

  it('updates the password and consumes a valid reset token', async () => {
    const token = 'a'.repeat(64);
    const user = {
      id: 5,
      isActive: true,
      password: await hash('old-password', 10),
      passwordResetTokenHash: createHash('sha256')
        .update(token)
        .digest('hex'),
      passwordResetExpiresAt: new Date(Date.now() + 60_000),
      passwordResetRequiresApproval: false,
    };
    userRepository.findOne.mockResolvedValue(user);

    const result = await service.completeReset(token, 'new-password');

    expect(await compare('new-password', user.password)).toBe(true);
    expect(user.passwordResetTokenHash).toBeNull();
    expect(user.passwordResetExpiresAt).toBeNull();
    expect(user.passwordResetRequiresApproval).toBe(false);
    expect(result).toEqual({
      message: 'Password berhasil diperbarui. Silakan masuk kembali.',
    });
  });

  it('rejects unknown reset tokens', async () => {
    userRepository.findOne.mockResolvedValue(null);

    await expect(
      service.completeReset('b'.repeat(64), 'new-password'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('rejects expired reset tokens', async () => {
    const token = 'c'.repeat(64);
    userRepository.findOne.mockResolvedValue({
      id: 5,
      isActive: true,
      password: await hash('old-password', 10),
      passwordResetTokenHash: createHash('sha256')
        .update(token)
        .digest('hex'),
      passwordResetExpiresAt: new Date(Date.now() - 1),
      passwordResetRequiresApproval: false,
    });

    await expect(
      service.completeReset(token, 'new-password'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('requires explicit approval before completing an admin-requested reset', async () => {
    const token = 'd'.repeat(64);
    const user = {
      id: 5,
      isActive: true,
      password: await hash('old-password', 10),
      passwordResetTokenHash: createHash('sha256')
        .update(token)
        .digest('hex'),
      passwordResetExpiresAt: new Date(Date.now() + 60_000),
      passwordResetRequiresApproval: true,
    };
    userRepository.findOne.mockResolvedValue(user);

    await expect(
      service.completeReset(token, 'new-password'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userRepository.save).not.toHaveBeenCalled();

    await service.completeReset(token, 'new-password', true);

    expect(await compare('new-password', user.password)).toBe(true);
    expect(user.passwordResetRequiresApproval).toBe(false);
  });
});
