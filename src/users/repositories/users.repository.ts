import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateUserDto } from '../dto/create-user.dto';
import { User } from '../entities/user.entity';

@Injectable()
export class UsersRepository {
  constructor(@InjectRepository(User) private readonly repository: Repository<User>) {}

  findByEmail(email: string): Promise<User | null> {
    return this.repository.findOne({ where: { email } });
  }

  findById(id: number): Promise<User | null> {
    return this.repository.findOne({ where: { id } });
  }

  findAll(): Promise<Omit<User, 'password'>[]> {
    return this.repository.find({
      select: { id: true, name: true, email: true, isNotificationEnabled: true },
      order: { id: 'ASC' },
    });
  }

  async create(dto: CreateUserDto, hashedPassword: string): Promise<User> {
    const user = this.repository.create({
      name: dto.name,
      email: dto.email.toLowerCase(),
      password: hashedPassword,
      isNotificationEnabled: dto.isNotificationEnabled ?? true,
    });
    return this.repository.save(user);
  }
}
