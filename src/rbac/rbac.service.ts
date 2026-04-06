import { Injectable } from '@nestjs/common';
import { RoleRepository } from '../repositories/role.repository';
import { PermissionRepository } from '../repositories/permission.repository';

@Injectable()
export class RbacService {
  constructor(
    private roleRepository: RoleRepository,
    private permissionRepository: PermissionRepository,
  ) {}

  /**
   * Check if a user has a specific permission
   * @param userId - User ID
   * @param permissionName - Permission name (e.g., 'users.create')
   * @param guardName - Guard context (default: 'web')
   */
  async userHasPermission(
    userId: string,
    permissionName: string,
    guardName: string = 'web',
  ): Promise<boolean> {
    const allPermissions = await this.getUserPermissions(userId, guardName);
    return allPermissions.has(permissionName);
  }

  /**
   * Check if a user has any of the specified permissions
   * @param userId - User ID
   * @param permissionNames - Array of permission names
   * @param guardName - Guard context (default: 'web')
   */
  async userHasAnyPermission(
    userId: string,
    permissionNames: string[],
    guardName: string = 'web',
  ): Promise<boolean> {
    const allPermissions = await this.getUserPermissions(userId, guardName);
    return permissionNames.some((permission) => allPermissions.has(permission));
  }

  /**
   * Check if a user has all of the specified permissions
   * @param userId - User ID
   * @param permissionNames - Array of permission names
   * @param guardName - Guard context (default: 'web')
   */
  async userHasAllPermissions(
    userId: string,
    permissionNames: string[],
    guardName: string = 'web',
  ): Promise<boolean> {
    const allPermissions = await this.getUserPermissions(userId, guardName);
    return permissionNames.every((permission) => allPermissions.has(permission));
  }

  /**
   * Check if a user has a specific role
   * @param userId - User ID
   * @param roleName - Role name (e.g., 'admin')
   * @param guardName - Guard context (default: 'web')
   */
  async userHasRole(userId: string, roleName: string, guardName: string = 'web'): Promise<boolean> {
    const userRoles = await this.getUserRoles(userId, guardName);
    return userRoles.some((role) => role.name === roleName);
  }

  /**
   * Check if a user has any of the specified roles
   * @param userId - User ID
   * @param roleNames - Array of role names
   * @param guardName - Guard context (default: 'web')
   */
  async userHasAnyRole(
    userId: string,
    roleNames: string[],
    guardName: string = 'web',
  ): Promise<boolean> {
    const userRoles = await this.getUserRoles(userId, guardName);
    const userRoleNames = userRoles.map((role) => role.name);
    return roleNames.some((roleName) => userRoleNames.includes(roleName));
  }

  /**
   * Get all permissions for a user (from roles and direct assignments)
   * @param userId - User ID
   * @param guardName - Guard context (default: 'web')
   * @returns Set of permission names
   */
  async getUserPermissions(userId: string, guardName: string = 'web'): Promise<Set<string>> {
    const permissions = new Set<string>();

    // Get permissions from roles
    const rolePermissions = await this.roleRepository.getModelPermissions(userId, 'User');
    rolePermissions
      .filter((p) => p.guardName === guardName)
      .forEach((p) => permissions.add(p.name));

    // Get direct permissions
    const directPermissions = await this.permissionRepository.getModelDirectPermissions(
      userId,
      'User',
    );
    directPermissions
      .filter((p) => p.guardName === guardName)
      .forEach((p) => permissions.add(p.name));

    return permissions;
  }

  /**
   * Get all roles for a user
   * @param userId - User ID
   * @param guardName - Guard context (default: 'web')
   * @returns Array of roles
   */
  async getUserRoles(userId: string, guardName: string = 'web') {
    const userRoles = await this.roleRepository.getModelRoles(userId, 'User');
    return userRoles.filter((role) => role.guardName === guardName);
  }

  /**
   * Assign a role to a user
   * @param userId - User ID
   * @param roleId - Role ID
   * @param modelType - Model type (default: 'User')
   */
  async assignRoleToUser(
    userId: string,
    roleId: string,
    modelType: string = 'User',
  ): Promise<void> {
    await this.roleRepository.assignToModel(roleId, userId, modelType);
  }

  /**
   * Remove a role from a user
   * @param userId - User ID
   * @param roleId - Role ID
   * @param modelType - Model type (default: 'User')
   */
  async removeRoleFromUser(
    userId: string,
    roleId: string,
    modelType: string = 'User',
  ): Promise<void> {
    await this.roleRepository.removeFromModel(roleId, userId, modelType);
  }

  /**
   * Assign a permission directly to a user
   * @param userId - User ID
   * @param permissionId - Permission ID
   * @param modelType - Model type (default: 'User')
   */
  async assignPermissionToUser(
    userId: string,
    permissionId: string,
    modelType: string = 'User',
  ): Promise<void> {
    await this.permissionRepository.assignToModel(permissionId, userId, modelType);
  }

  /**
   * Remove a permission from a user
   * @param userId - User ID
   * @param permissionId - Permission ID
   * @param modelType - Model type (default: 'User')
   */
  async removePermissionFromUser(
    userId: string,
    permissionId: string,
    modelType: string = 'User',
  ): Promise<void> {
    await this.permissionRepository.removeFromModel(permissionId, userId, modelType);
  }

  /**
   * Sync user roles (replace all existing roles)
   * @param userId - User ID
   * @param roleIds - Array of role IDs
   * @param modelType - Model type (default: 'User')
   */
  async syncUserRoles(
    userId: string,
    roleIds: string[],
    modelType: string = 'User',
  ): Promise<void> {
    // Remove all existing roles
    await this.roleRepository.removeAllFromModel(userId, modelType);

    // Assign new roles
    for (const roleId of roleIds) {
      await this.roleRepository.assignToModel(roleId, userId, modelType);
    }
  }

  async syncRoles(role: string, userId: string) {
    await this.roleRepository.syncRoles(role, userId);
  }
}
