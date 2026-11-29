import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { adminConfig } from './admin.config';

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user || !adminConfig.userIds.includes(request.user.id)) {
      throw new ForbiddenException('Esta operación requiere una cuenta administradora');
    }
    return true;
  }
}
