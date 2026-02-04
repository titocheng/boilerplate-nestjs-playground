import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RbacService } from '../rbac.service';
import { RBAC_ROLES_KEY } from '../decorators/rbac-roles.decorator';

@Injectable()
export class RbacRolesGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private rbacService: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(RBAC_ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || !user.id) {
      throw new ForbiddenException('User not authenticated');
    }

    const hasAnyRole = await this.rbacService.userHasAnyRole(user.id, requiredRoles);

    if (!hasAnyRole) {
      throw new ForbiddenException(
        `You do not have the required roles: ${requiredRoles.join(', ')}`,
      );
    }

    return true;
  }
}
