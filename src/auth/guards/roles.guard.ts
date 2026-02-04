import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RbacService } from '../../rbac/rbac.service';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';

/**
 * @deprecated Use RbacRolesGuard from rbac/guards/rbac-roles.guard.ts instead
 * This guard is maintained for backwards compatibility and uses the new RBAC system
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private rbacService: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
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
