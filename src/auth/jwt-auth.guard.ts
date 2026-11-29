import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthenticatedRequest } from './authenticated-request';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const match = authorization?.match(/^Bearer ([^\s]+)$/i);
    if (!match) {
      throw new UnauthorizedException('Debes iniciar sesión y enviar un token Bearer');
    }

    try {
      const payload = await this.jwtService.verifyAsync<{ sub: string; exp: number }>(match[1]);
      if (typeof payload.sub !== 'string' || !/^[1-9]\d*$/.test(payload.sub)
        || !Number.isSafeInteger(Number(payload.sub)) || !Number.isInteger(payload.exp)) {
        throw new Error('Token sin una identidad o vencimiento válido');
      }
      request.user = { id: Number(payload.sub) };
      return true;
    } catch {
      throw new UnauthorizedException('Tu sesión es inválida o ha vencido; inicia sesión de nuevo');
    }
  }
}
