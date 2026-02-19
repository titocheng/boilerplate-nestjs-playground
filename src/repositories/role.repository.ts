import { Injectable } from '@nestjs/common';
import { eq, and, inArray } from 'drizzle-orm';
import { v4 as uuidv4 } from 'uuid';
import {
  roles,
  permissions,
  roleHasPermissions,
  modelHasRoles,
} from '../drizzle/schema';
import { BaseRepository } from './base.repository';

export interface CreateRoleData {
  id: string;
  name: string;
  guardName?: string;
  description?: string;
}

export interface UpdateRoleData {
  name?: string;
  description?: string;
}

@Injectable()
export class RoleRepository extends BaseRepository {
  /**
   * Create a new role
   */
  async create(data: CreateRoleData) {
    const now = new Date();
    await this.db.insert(roles).values({
      ...data,
      guardName: data.guardName || 'web',
      createdAt: now,
      updatedAt: now,
    });
  }

  /**
   * Find all roles by guard name
   */
  async findAll(guardName: string = 'web') {
    return await this.db
      .select()
      .from(roles)
      .where(eq(roles.guardName, guardName))
      .orderBy(roles.name);
  }

  /**
   * Find a role by ID
   */
  async findById(id: string) {
    const [role] = await this.db.select().from(roles).where(eq(roles.id, id)).limit(1);
    return role || null;
  }

  /**
   * Find a role by name and guard
   */
  async findByName(name: string, guardName: string = 'web') {
    const [role] = await this.db
      .select()
      .from(roles)
      .where(and(eq(roles.name, name.toLowerCase()), eq(roles.guardName, guardName)))
      .limit(1);

    return role || null;
  }

  /**
   * Update a role
   */
  async update(id: string, data: UpdateRoleData) {
    const updateData: any = {
      updatedAt: new Date(),
    };

    if (data.name) {
      updateData.name = data.name.toLowerCase();
    }

    if (data.description !== undefined) {
      updateData.description = data.description;
    }

    await this.db.update(roles).set(updateData).where(eq(roles.id, id));
  }

  /**
   * Delete a role
   */
  async delete(id: string) {
    await this.db.delete(roles).where(eq(roles.id, id));
  }

  /**
   * Get role with its permissions
   */
  async getRoleWithPermissions(roleId: string) {
    const role = await this.findById(roleId);
    if (!role) return null;

    const rolePermissions = await this.db
      .select({
        id: permissions.id,
        name: permissions.name,
        description: permissions.description,
      })
      .from(roleHasPermissions)
      .innerJoin(permissions, eq(roleHasPermissions.permissionId, permissions.id))
      .where(eq(roleHasPermissions.roleId, roleId));

    return {
      ...role,
      permissions: rolePermissions,
    };
  }

  /**
   * Assign permissions to a role (replaces existing)
   */
  async assignPermissions(roleId: string, permissionIds: string[]) {
    // Remove existing permissions
    await this.db.delete(roleHasPermissions).where(eq(roleHasPermissions.roleId, roleId));

    // Assign new permissions
    if (permissionIds.length > 0) {
      await this.db.insert(roleHasPermissions).values(
        permissionIds.map((permissionId) => ({
          roleId,
          permissionId,
        })),
      );
    }
  }

  /**
   * Get permissions for a role
   */
  async getPermissions(roleId: string) {
    return await this.db
      .select({
        id: permissions.id,
        name: permissions.name,
        guardName: permissions.guardName,
        description: permissions.description,
      })
      .from(roleHasPermissions)
      .innerJoin(permissions, eq(roleHasPermissions.permissionId, permissions.id))
      .where(eq(roleHasPermissions.roleId, roleId));
  }

  /**
   * Assign role to model (user)
   */
  async assignToModel(roleId: string, modelId: string, modelType: string = 'User') {
    await this.db.insert(modelHasRoles).values({
      roleId,
      modelId,
      modelType,
    });
  }

  /**
   * Remove role from model
   */
  async removeFromModel(roleId: string, modelId: string, modelType: string = 'User') {
    await this.db
      .delete(modelHasRoles)
      .where(
        and(
          eq(modelHasRoles.roleId, roleId),
          eq(modelHasRoles.modelId, modelId),
          eq(modelHasRoles.modelType, modelType),
        ),
      );
  }

  /**
   * Get roles for a model
   */
  async getModelRoles(modelId: string, modelType: string = 'User') {
    return await this.db
      .select({
        id: roles.id,
        name: roles.name,
        guardName: roles.guardName,
        description: roles.description,
      })
      .from(modelHasRoles)
      .innerJoin(roles, eq(modelHasRoles.roleId, roles.id))
      .where(and(eq(modelHasRoles.modelId, modelId), eq(modelHasRoles.modelType, modelType)));
  }

  /**
   * Remove all roles from a model
   */
  async removeAllFromModel(modelId: string, modelType: string = 'User') {
    await this.db
      .delete(modelHasRoles)
      .where(and(eq(modelHasRoles.modelId, modelId), eq(modelHasRoles.modelType, modelType)));
  }

  /**
   * Check if model has role
   */
  async modelHasRole(modelId: string, roleName: string, modelType: string = 'User') {
    const result = await this.db
      .select()
      .from(modelHasRoles)
      .innerJoin(roles, eq(modelHasRoles.roleId, roles.id))
      .where(
        and(
          eq(modelHasRoles.modelId, modelId),
          eq(modelHasRoles.modelType, modelType),
          eq(roles.name, roleName.toLowerCase()),
        ),
      )
      .limit(1);

    return result.length > 0;
  }

  /**
   * Get all permissions for a model (through roles)
   */
  async getModelPermissions(modelId: string, modelType: string = 'User') {
    // Get all role IDs for the model
    const modelRoles = await this.db
      .select({ roleId: modelHasRoles.roleId })
      .from(modelHasRoles)
      .where(and(eq(modelHasRoles.modelId, modelId), eq(modelHasRoles.modelType, modelType)));

    if (modelRoles.length === 0) {
      return [];
    }

    const roleIds = modelRoles.map((r) => r.roleId);

    // Get all permissions for these roles
    return await this.db
      .select({
        id: permissions.id,
        name: permissions.name,
        guardName: permissions.guardName,
        description: permissions.description,
      })
      .from(roleHasPermissions)
      .innerJoin(permissions, eq(roleHasPermissions.permissionId, permissions.id))
      .where(inArray(roleHasPermissions.roleId, roleIds));
  }

  /**
   * Sync a role for a user (replaces all existing roles with the specified role)
   * @param roleName - The name of the role to assign
   * @param modelId - The ID of the user/model
   * @param modelType - The type of model (default: 'User')
   * @param guardName - The guard name for the role (default: 'web')
   */
  async syncRoles(
    roleName: string,
    modelId: string,
    modelType: string = 'User',
    guardName: string = 'web',
  ) {
    // Normalize role name to lowercase
    const normalizedName = roleName.toLowerCase();

    // Find or create the role
    let role = await this.findByName(normalizedName, guardName);


    if (!role) {
      throw new Error(`Failed to create or find role: ${roleName}`);
    }

    // Remove all existing roles from the model
    // await this.removeAllFromModel(modelId, modelType);

    // Assign the new role to the model
    await this.assignToModel(role.id, modelId, modelType);

    return role;
  }
}

