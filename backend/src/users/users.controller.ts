import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  StreamableFile,
  Param,
  ParseIntPipe,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';

import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import { mkdirSync, createReadStream } from 'fs';
import { extname, join } from 'path';

import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';
import { CreateManagedUserDto } from './dto/create-managed-user.dto';
import { UpdateUserActiveDto } from './dto/update-user-active.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../entities/user.entity';
import { PasswordResetService } from '../auth/password-reset.service';

interface AuthenticatedRequest {
  user: {
    userId: number;
    email: string;
    role: UserRole;
  };
}

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly passwordResetService: PasswordResetService,
  ) {}

  @Get('count')
  async getUserCount(): Promise<number> {
    return this.usersService.getUserCount();
  }

  @Get('team-members')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPERVISOR)
  async getTeamMembers() {
    return this.usersService.findMembers();
  }

  @Get('supervisors')
  @UseGuards(JwtAuthGuard)
  async getSupervisors() {
    return this.usersService.findSupervisors();
  }

  @Get('admin/users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async listUsers() {
    return this.usersService.listUsers();
  }

  @Post('admin/users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async createManagedUser(
    @Body() createManagedUserDto: CreateManagedUserDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.usersService.createManagedUser(
      createManagedUserDto,
      req.user.userId,
    );
  }

  @Get('admin/users/:id/photo')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async getUserProfilePhoto(
    @Param('id', ParseIntPipe) userId: number,
  ) {
    const result = await this.usersService.getProfilePhoto(userId);

    return new StreamableFile(createReadStream(result.filePath), {
      type: result.contentType,
    });
  }

  @Patch('admin/users/:id/role')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async updateUserRole(
    @Param('id', ParseIntPipe) userId: number,
    @Req() req: AuthenticatedRequest,
    @Body() updateUserRoleDto: UpdateUserRoleDto,
  ) {
    return this.usersService.updateRole(
      userId,
      updateUserRoleDto.role,
      req.user.userId,
    );
  }

  @Patch('admin/users/:id/active')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async updateUserActiveStatus(
    @Param('id', ParseIntPipe) userId: number,
    @Req() req: AuthenticatedRequest,
    @Body() updateUserActiveDto: UpdateUserActiveDto,
  ) {
    return this.usersService.updateActiveStatus(
      userId,
      updateUserActiveDto.isActive,
      req.user.userId,
    );
  }

  @Post('admin/users/:id/password-reset-request')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async requestUserPasswordReset(
    @Param('id', ParseIntPipe) userId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.passwordResetService.requestAdminReset(
      userId,
      req.user.userId,
    );
  }

  @Post('register')
  async register(@Body() createUserDto: CreateUserDto) {
    return this.usersService.register(createUserDto);
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  async getProfile(@Req() req: AuthenticatedRequest) {
    return this.usersService.getProfile(req.user.userId);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  async updateProfile(
    @Req() req: AuthenticatedRequest,
    @Body() updateProfileDto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(
      req.user.userId,
      updateProfileDto.name,
      updateProfileDto.email,
    );
  }

  @Patch('profile/password')
  @UseGuards(JwtAuthGuard)
  async updatePassword(
    @Req() req: AuthenticatedRequest,
    @Body() updatePasswordDto: UpdatePasswordDto,
  ) {
    return this.usersService.updatePassword(
      req.user.userId,
      updatePasswordDto.currentPassword,
      updatePasswordDto.newPassword,
    );
  }

  // Upload atau ganti foto profil
  @Post('profile/photo')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (req, file, callback) => {
          const directory = join(
            process.cwd(),
            'uploads',
            'profile',
          );

          mkdirSync(directory, { recursive: true });
          callback(null, directory);
        },

        filename: (req, file, callback) => {
          const extension = extname(file.originalname).toLowerCase();
          callback(null, `${randomUUID()}${extension}`);
        },
      }),

      limits: {
        fileSize: 5 * 1024 * 1024,
      },

      fileFilter: (req, file, callback) => {
        const extension = extname(file.originalname).toLowerCase();

        const allowedExtensions = [
          '.jpg',
          '.jpeg',
          '.png',
          '.webp',
        ];

        const allowedMimeTypes = [
          'image/jpeg',
          'image/png',
          'image/webp',
        ];

        if (
          !allowedExtensions.includes(extension) ||
          !allowedMimeTypes.includes(file.mimetype)
        ) {
          return callback(
            new BadRequestException(
              'Format foto harus JPG, JPEG, PNG, atau WEBP.',
            ),
            false,
          );
        }

        callback(null, true);
      },
    }),
  )
  async uploadProfilePhoto(
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Pilih file foto terlebih dahulu.');
    }

    return this.usersService.updateProfilePhoto(
      req.user.userId,
      file,
    );
  }

  // Mengambil file foto profil
  @Get('profile/photo')
  @UseGuards(JwtAuthGuard)
  async getProfilePhoto(
    @Req() req: AuthenticatedRequest,
  ) {
    const result = await this.usersService.getProfilePhoto(
      req.user.userId,
    );

    return new StreamableFile(
      createReadStream(result.filePath),
      {
        type: result.contentType,
      },
    );
  }
}
