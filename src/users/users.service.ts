import { ConflictException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { CreateUserDto } from './dto/create-user.dto';
import { User } from './entities/user.entity';
import { UsersRepository } from './repositories/users.repository';
import { QueryFailedError } from 'typeorm';

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async create(dto: CreateUserDto): Promise<Omit<User, 'password'>> {
    if (await this.usersRepository.findByEmail(dto.email.toLowerCase())) {
      throw new ConflictException('Ya existe un usuario con este correo electrónico');
    }
    try {
      const user = await this.usersRepository.create(dto, await bcrypt.hash(dto.password, 10));
      const { password: _password, ...safeUser } = user;
      return safeUser;
    } catch (error) {
      // El índice único también resuelve registros concurrentes del mismo correo.
      if (error instanceof QueryFailedError && error.driverError.code === '23505') {
        throw new ConflictException('Ya existe un usuario con este correo electrónico');
      }
      throw error;
    }
  }

  findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findByEmail(email.toLowerCase());
  }

  findById(id: number): Promise<User | null> {
    return this.usersRepository.findById(id);
  }

  async findAll(): Promise<Omit<User, 'password'>[]> {
    const users = await this.usersRepository.findAll();
    return users.map(({ id, name, email, isNotificationEnabled }) => ({
      id, name, email, isNotificationEnabled,
    }));
  }
}
