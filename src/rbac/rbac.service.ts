import { Injectable, Inject } from '@nestjs/common';
import { eq, and, inArray } from 'drizzle-orm';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema';

@Injectable()
export class RbacService {
  constructor(
    @Inject('DRIZZLE_DB')
    private db: PostgresJsDatabase<typeof schema>,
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

    // Get user roles
    const userRoles = await this.db
      .select({
        roleId: schema.modelHasRoles.roleId,
      })
      .from(schema.modelHasRoles)
      .where(
        and(eq(schema.modelHasRoles.modelId, userId), eq(schema.modelHasRoles.modelType, 'User')),
      );

    if (userRoles.length > 0) {
      const roleIds = userRoles.map((r) => r.roleId);

      // Get permissions from roles
      const rolePermissions = await this.db
        .select({
          name: schema.permissions.name,
        })
        .from(schema.roleHasPermissions)
        .innerJoin(
          schema.permissions,
          eq(schema.roleHasPermissions.permissionId, schema.permissions.id),
        )
        .where(
          and(
            inArray(schema.roleHasPermissions.roleId, roleIds),
            eq(schema.permissions.guardName, guardName),
          ),
        );

      rolePermissions.forEach((p) => permissions.add(p.name));
    }

    // Get direct permissions
    const directPermissions = await this.db
      .select({
        name: schema.permissions.name,
      })
      .from(schema.modelHasPermissions)
      .innerJoin(
        schema.permissions,
        eq(schema.modelHasPermissions.permissionId, schema.permissions.id),
      )
      .where(
        and(
          eq(schema.modelHasPermissions.modelId, userId),
          eq(schema.modelHasPermissions.modelType, 'User'),
          eq(schema.permissions.guardName, guardName),
        ),
      );

    directPermissions.forEach((p) => permissions.add(p.name));

    return permissions;
  }

  /**
   * Get all roles for a user
   * @param userId - User ID
   * @param guardName - Guard context (default: 'web')
   * @returns Array of roles
   */
  async getUserRoles(userId: string, guardName: string = 'web') {
    const userRoles = await this.db
      .select({
        id: schema.roles.id,
        name: schema.roles.name,
        description: schema.roles.description,
        guardName: schema.roles.guardName,
      })
      .from(schema.modelHasRoles)
      .innerJoin(schema.roles, eq(schema.modelHasRoles.roleId, schema.roles.id))
      .where(
        and(
          eq(schema.modelHasRoles.modelId, userId),
          eq(schema.modelHasRoles.modelType, 'User'),
          eq(schema.roles.guardName, guardName),
        ),
      );

    return userRoles;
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
    await this.db
      .insert(schema.modelHasRoles)
      .values({
        roleId,
        modelId: userId,
        modelType,
      })
      .onConflictDoNothing();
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
    await this.db
      .delete(schema.modelHasRoles)
      .where(
        and(
          eq(schema.modelHasRoles.roleId, roleId),
          eq(schema.modelHasRoles.modelId, userId),
          eq(schema.modelHasRoles.modelType, modelType),
        ),
      );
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
    await this.db
      .insert(schema.modelHasPermissions)
      .values({
        permissionId,
        modelId: userId,
        modelType,
      })
      .onConflictDoNothing();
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
    await this.db
      .delete(schema.modelHasPermissions)
      .where(
        and(
          eq(schema.modelHasPermissions.permissionId, permissionId),
          eq(schema.modelHasPermissions.modelId, userId),
          eq(schema.modelHasPermissions.modelType, modelType),
        ),
      );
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
    await this.db
      .delete(schema.modelHasRoles)
      .where(
        and(
          eq(schema.modelHasRoles.modelId, userId),
          eq(schema.modelHasRoles.modelType, modelType),
        ),
      );

    // Assign new roles
    if (roleIds.length > 0) {
      await this.db.insert(schema.modelHasRoles).values(
        roleIds.map((roleId) => ({
          roleId,
          modelId: userId,
          modelType,
        })),
      );
    }
  }
}
