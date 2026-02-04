import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/**
 * @deprecated Use RbacRoles from rbac/decorators/rbac-roles.decorator.ts instead
 * This decorator is maintained for backwards compatibility
 *
 * @example
 * // Old way (still works)
 * @Roles('admin', 'manager')
 *
 * // New way (recommended)
 * @RbacRoles('admin', 'manager')
 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
