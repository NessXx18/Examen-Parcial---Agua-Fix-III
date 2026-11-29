import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { UsersRepository } from './repositories/users.repository';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { AdminGuard } from './admin.guard';
import { TokensModule } from '../auth/tokens.module';

@Module({
  imports: [TypeOrmModule.forFeature([User]), TokensModule],
  controllers: [UsersController],
  providers: [UsersRepository, UsersService, AdminGuard],
  exports: [UsersService],
})
export class UsersModule {}
