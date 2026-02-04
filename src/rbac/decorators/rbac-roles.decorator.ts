import { SetMetadata } from '@nestjs/common';

export const RBAC_ROLES_KEY = 'rbac_roles';
export const RbacRoles = (...roles: string[]) => SetMetadata(RBAC_ROLES_KEY, roles);
