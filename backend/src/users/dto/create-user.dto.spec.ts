import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateUserDto } from './create-user.dto';

describe('CreateUserDto guest task limit', () => {
  const task = { title: 'Guest task' };

  it('accepts up to five guest tasks', async () => {
    const dto = plainToInstance(CreateUserDto, {
      name: 'New user',
      email: 'new@example.com',
      password: 'strong-password',
      guestTasks: Array.from({ length: 5 }, () => task),
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects more than five guest tasks', async () => {
    const dto = plainToInstance(CreateUserDto, {
      name: 'New user',
      email: 'new@example.com',
      password: 'strong-password',
      guestTasks: Array.from({ length: 6 }, () => task),
    });

    const errors = await validate(dto);

    expect(
      errors.find((error) => error.property === 'guestTasks')?.constraints,
    ).toHaveProperty('arrayMaxSize');
  });
});
