import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { UserRole } from '../../entities/user.entity';

export class UpdateUserRoleDto {
  @IsEnum(UserRole)
  @ApiProperty({
    description: 'Peran akun pengguna.',
    enum: ['Admin', 'Supervisor', 'Member'],
    example: 'Supervisor',
  })
  role: UserRole;
}
