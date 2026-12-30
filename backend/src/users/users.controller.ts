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
  Get,
  Post,
  Patch,
  Delete,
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
import { CreateAdminUserDto } from './dto/create-admin-user.dto';
import { ManageSupervisorTeamDto } from './dto/manage-supervisor-team.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../entities/user.entity';

interface AuthenticatedRequest {
  user: {
    userId: number;
    email: string;
    role: UserRole;
  };
}

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @ApiOperation({
    summary: 'Menghitung jumlah akun pengguna',
    description: 'Endpoint GET /users/count.',
  })
  @ApiResponse({
    status: 200,
    description: 'Jumlah akun terdaftar.',
    schema: { type: 'integer', example: 42 },
  })
  @Get('count')
  async getUserCount(): Promise<number> {
    return this.usersService.getUserCount();
  }

  @ApiOperation({
    summary: 'Melihat anggota tim yang dapat ditugaskan',
    description: 'Endpoint GET /users/team-members.',
  })
  @ApiResponse({
    status: 200,
    description: 'Melihat anggota tim yang dapat ditugaskan berhasil.',
  })
  @Get('team-members')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPERVISOR)
  async getTeamMembers(@Req() req: AuthenticatedRequest) {
    return this.usersService.findMembers(req.user.userId);
  }

  @ApiOperation({
    summary: 'Melihat daftar akun Supervisor',
    description: 'Endpoint GET /users/supervisors.',
  })
  @ApiResponse({
    status: 200,
    description: 'Melihat daftar akun Supervisor berhasil.',
  })
  @Get('supervisors')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getSupervisors() {
    return this.usersService.findSupervisors();
  }

  @ApiOperation({
    summary: 'Admin melihat daftar pengguna',
    description: 'Endpoint GET /users/admin/users.',
  })
  @ApiResponse({
    status: 200,
    description: 'Admin melihat daftar pengguna berhasil.',
  })
  @Get('admin/users')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async listUsers() {
    return this.usersService.listUsers();
  }

  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Admin mengunduh foto profil pengguna',
    description: 'Endpoint GET /users/admin/users/:id/photo.',
  })
  @ApiResponse({
    status: 200,
    description: 'Admin mengunduh foto profil pengguna berhasil.',
  })
  @Get('admin/teams')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async listSupervisorTeams() {
    return this.usersService.listSupervisorTeams();
  }

  @Post('admin/teams')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async createSupervisorTeam(@Body() dto: ManageSupervisorTeamDto) {
    return this.usersService.createSupervisorTeam(dto);
  }

  @Patch('admin/teams/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async updateSupervisorTeam(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ManageSupervisorTeamDto,
  ) {
    return this.usersService.updateSupervisorTeam(id, dto);
  }

  @Delete('admin/teams/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async deleteSupervisorTeam(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.deleteSupervisorTeam(id);
  }

  @Post('admin/users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async createAdminUser(@Body() createAdminUserDto: CreateAdminUserDto) {
    return this.usersService.createAdminUser(createAdminUserDto);
  }

  @Get('admin/users/:id/photo')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async getUserProfilePhoto(@Param('id', ParseIntPipe) userId: number) {
    const result = await this.usersService.getProfilePhoto(userId);

    return new StreamableFile(createReadStream(result.filePath), {
      type: result.contentType,
    });
  }

  @ApiParam({
    name: 'id',
    description: 'ID numerik sumber daya.',
    type: Number,
    example: 1,
  })
  @ApiOperation({
    summary: 'Admin mengubah peran pengguna',
    description: 'Endpoint PATCH /users/admin/users/:id/role.',
  })
  @ApiResponse({
    status: 200,
    description: 'Admin mengubah peran pengguna berhasil.',
  })
  @Patch('admin/users/:id/role')
  @ApiBearerAuth()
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

  @ApiOperation({
    summary: 'Mendaftarkan akun baru',
    description: 'Endpoint POST /users/register.',
  })
  @ApiResponse({ status: 201, description: 'Mendaftarkan akun baru berhasil.' })
  @Post('register')
  async register(@Body() createUserDto: CreateUserDto) {
    return this.usersService.register(createUserDto);
  }

  @ApiOperation({
    summary: 'Melihat profil akun sendiri',
    description: 'Endpoint GET /users/profile.',
  })
  @ApiResponse({
    status: 200,
    description: 'Melihat profil akun sendiri berhasil.',
  })
  @Get('profile')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getProfile(@Req() req: AuthenticatedRequest) {
    return this.usersService.getProfile(req.user.userId);
  }

  @ApiOperation({
    summary: 'Memperbarui nama dan email profil',
    description: 'Endpoint PATCH /users/profile.',
  })
  @ApiResponse({
    status: 200,
    description: 'Memperbarui nama dan email profil berhasil.',
  })
  @Patch('profile')
  @ApiBearerAuth()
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

  @ApiOperation({
    summary: 'Mengubah password akun',
    description: 'Endpoint PATCH /users/profile/password.',
  })
  @ApiResponse({ status: 200, description: 'Mengubah password akun berhasil.' })
  @Patch('profile/password')
  @ApiBearerAuth()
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
  @ApiOperation({
    summary: 'Mengunggah atau mengganti foto profil',
    description: 'Endpoint POST /users/profile/photo.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Berhasil menjalankan operasi endpoint.',
  })
  @Post('profile/photo')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (req, file, callback) => {
          const directory = join(process.cwd(), 'uploads', 'profile');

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

        const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp'];

        const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];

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

    return this.usersService.updateProfilePhoto(req.user.userId, file);
  }

  // Mengambil file foto profil
  @ApiOperation({
    summary: 'Mengunduh foto profil sendiri',
    description: 'Endpoint GET /users/profile/photo.',
  })
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiResponse({
    status: 200,
    description: 'Berhasil mengambil data dari endpoint.',
  })
  @Get('profile/photo')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async getProfilePhoto(@Req() req: AuthenticatedRequest) {
    const result = await this.usersService.getProfilePhoto(req.user.userId);

    return new StreamableFile(createReadStream(result.filePath), {
      type: result.contentType,
    });
  }
}
