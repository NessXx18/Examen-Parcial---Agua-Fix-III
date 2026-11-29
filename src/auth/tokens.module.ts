import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { authConfig } from './auth.config';
import { JwtAuthGuard } from './jwt-auth.guard';

@Module({
  imports: [JwtModule.register({
    secret: authConfig.secret,
    signOptions: {
      algorithm: 'HS256', expiresIn: authConfig.expiresIn,
      issuer: authConfig.issuer, audience: authConfig.audience,
    },
    verifyOptions: {
      algorithms: ['HS256'], issuer: authConfig.issuer, audience: authConfig.audience,
    },
  })],
  providers: [JwtAuthGuard],
  exports: [JwtModule, JwtAuthGuard],
})
export class TokensModule {}
