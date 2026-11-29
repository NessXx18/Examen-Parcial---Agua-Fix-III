import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TokensModule } from './tokens.module';

@Module({ imports: [UsersModule, TokensModule], controllers: [AuthController], providers: [AuthService] })
export class AuthModule {}
