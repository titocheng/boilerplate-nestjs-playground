import { Injectable } from '@nestjs/common';
import { eq, and, inArray } from 'drizzle-orm';
import { permissions, modelHasPermissions } from '../drizzle/schema';
import { BaseRepository } from './base.repository';

export interface CreatePermissionData {
  id: string;
  name: string;
  guardName?: string;
  description?: string;
}

export interface UpdatePermissionData {
  name?: string;
  description?: string;
}

@Injectable()
export class PermissionRepository extends BaseRepository {
  /**
   * Create a new permission
   */
  async create(data: CreatePermissionData) {
    const now = new Date();
    await this.db.insert(permissions).values({
      ...data,
      guardName: data.guardName || 'web',
      createdAt: now,
      updatedAt: now,
    });
  }

  /**
   * Find all permissions by guard name
   */
  async findAll(guardName: string = 'web') {
    return await this.db
      .select()
      .from(permissions)
      .where(eq(permissions.guardName, guardName))
      .orderBy(permissions.name);
  }

  /**
   * Find a permission by ID
   */
  async findById(id: string) {
    const [permission] = await this.db
      .select()
      .from(permissions)
      .where(eq(permissions.id, id))
      .limit(1);

    return permission || null;
  }

  /**
   * Find a permission by name and guard
   */
  async findByName(name: string, guardName: string = 'web') {
    const [permission] = await this.db
      .select()
      .from(permissions)
      .where(and(eq(permissions.name, name.toLowerCase()), eq(permissions.guardName, guardName)))
      .limit(1);

    return permission || null;
  }

  /**
   * Find multiple permissions by IDs
   */
  async findByIds(ids: string[]) {
    return await this.db
      .select()
      .from(permissions)
      .where(inArray(permissions.id, ids));
  }

  /**
   * Update a permission
   */
  async update(id: string, data: UpdatePermissionData) {
    const updateData: any = {
      updatedAt: new Date(),
    };

    if (data.name) {
      updateData.name = data.name.toLowerCase();
    }

    if (data.description !== undefined) {
      updateData.description = data.description;
    }

    await this.db.update(permissions).set(updateData).where(eq(permissions.id, id));
  }

  /**
   * Delete a permission
   */
  async delete(id: string) {
    await this.db.delete(permissions).where(eq(permissions.id, id));
  }

  /**
   * Assign permission directly to model
   */
  async assignToModel(permissionId: string, modelId: string, modelType: string = 'User') {
    await this.db.insert(modelHasPermissions).values({
      permissionId,
      modelId,
      modelType,
    });
  }

  /**
   * Remove permission from model
   */
  async removeFromModel(permissionId: string, modelId: string, modelType: string = 'User') {
    await this.db
      .delete(modelHasPermissions)
      .where(
        and(
          eq(modelHasPermissions.permissionId, permissionId),
          eq(modelHasPermissions.modelId, modelId),
          eq(modelHasPermissions.modelType, modelType),
        ),
      );
  }

  /**
   * Get direct permissions for a model (not through roles)
   */
  async getModelDirectPermissions(modelId: string, modelType: string = 'User') {
    return await this.db
      .select({
        id: permissions.id,
        name: permissions.name,
        guardName: permissions.guardName,
        description: permissions.description,
      })
      .from(modelHasPermissions)
      .innerJoin(permissions, eq(modelHasPermissions.permissionId, permissions.id))
      .where(
        and(
          eq(modelHasPermissions.modelId, modelId),
          eq(modelHasPermissions.modelType, modelType),
        ),
      );
  }

  /**
   * Remove all direct permissions from a model
   */
  async removeAllFromModel(modelId: string, modelType: string = 'User') {
    await this.db
      .delete(modelHasPermissions)
      .where(
        and(
          eq(modelHasPermissions.modelId, modelId),
          eq(modelHasPermissions.modelType, modelType),
        ),
      );
  }

  /**
   * Check if model has direct permission
   */
  async modelHasPermission(modelId: string, permissionName: string, modelType: string = 'User') {
    const result = await this.db
      .select()
      .from(modelHasPermissions)
      .innerJoin(permissions, eq(modelHasPermissions.permissionId, permissions.id))
      .where(
        and(
          eq(modelHasPermissions.modelId, modelId),
          eq(modelHasPermissions.modelType, modelType),
          eq(permissions.name, permissionName.toLowerCase()),
        ),
      )
      .limit(1);

    return result.length > 0;
  }
}

