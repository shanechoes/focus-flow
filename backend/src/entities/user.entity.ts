import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum UserRole {
  ADMIN = 'Admin',
  SUPERVISOR = 'Supervisor',
  MEMBER = 'Member',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn({ unsigned: true })
  id: number;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 150, unique: true })
  email: string;

  @Column({ length: 255, select: false })
  password: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Index('uq_users_password_reset_token_hash', { unique: true })
  @Column({
    name: 'password_reset_token_hash',
    type: 'char',
    length: 64,
    nullable: true,
    select: false,
  })
  passwordResetTokenHash: string | null;

  @Column({
    name: 'password_reset_expires_at',
    type: 'datetime',
    nullable: true,
    select: false,
  })
  passwordResetExpiresAt: Date | null;

  @Column({
    name: 'password_reset_requires_approval',
    type: 'boolean',
    default: false,
    select: false,
  })
  passwordResetRequiresApproval: boolean;

  @Column({
    type: 'enum',
    enum: UserRole,
    default: UserRole.MEMBER,
  })
  role: UserRole;

  @Column({ name: 'profile_photo', type: 'varchar', length: 255, nullable: true })
  profilePhoto: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;
}
