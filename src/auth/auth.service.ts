import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { authConfig } from './auth.config';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  register(dto: CreateUserDto) {
    return this.usersService.create(dto);
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user || !(await bcrypt.compare(dto.password, user.password))) {
      throw new UnauthorizedException('Correo electrónico o contraseña inválidos');
    }
    const { password: _password, ...safeUser } = user;
    return {
      ...safeUser,
      accessToken: await this.jwtService.signAsync({ sub: String(user.id) }),
      tokenType: 'Bearer',
      expiresIn: authConfig.expiresIn,
    };
  }

  async me(id: number) {
    const user = await this.usersService.findById(id);
    if (!user) {
      throw new UnauthorizedException('La cuenta de esta sesión ya no existe');
    }
    const { password: _password, ...safeUser } = user;
    return safeUser;
  }
}
