import { Injectable, Inject, NotFoundException, ConflictException } from '@nestjs/common';
import { eq, and } from 'drizzle-orm';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../../drizzle/schema';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { randomUUID } from 'crypto';

@Injectable()
export class PermissionsService {
  constructor(
    @Inject('DRIZZLE_DB')
    private db: PostgresJsDatabase<typeof schema>,
  ) {}

  async create(createPermissionDto: CreatePermissionDto) {
    const { name, guardName = 'web', description } = createPermissionDto;

    // Check if permission already exists
    const existing = await this.db
      .select()
      .from(schema.permissions)
      .where(
        and(
          eq(schema.permissions.name, name.toLowerCase()),
          eq(schema.permissions.guardName, guardName),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException(`Permission '${name}' already exists`);
    }

    const permissionId = randomUUID();
    const now = new Date();

    await this.db.insert(schema.permissions).values({
      id: permissionId,
      name: name.toLowerCase(),
      guardName,
      description,
      createdAt: now,
      updatedAt: now,
    });

    return this.findOne(permissionId);
  }

  async findAll(guardName: string = 'web') {
    return await this.db
      .select()
      .from(schema.permissions)
      .where(eq(schema.permissions.guardName, guardName))
      .orderBy(schema.permissions.name);
  }

  async findOne(id: string) {
    const permission = await this.db
      .select()
      .from(schema.permissions)
      .where(eq(schema.permissions.id, id))
      .limit(1);

    if (permission.length === 0) {
      throw new NotFoundException(`Permission with ID '${id}' not found`);
    }

    return permission[0];
  }

  async findByName(name: string, guardName: string = 'web') {
    const permission = await this.db
      .select()
      .from(schema.permissions)
      .where(
        and(
          eq(schema.permissions.name, name.toLowerCase()),
          eq(schema.permissions.guardName, guardName),
        ),
      )
      .limit(1);

    if (permission.length === 0) {
      throw new NotFoundException(`Permission '${name}' not found`);
    }

    return permission[0];
  }

  async remove(id: string) {
    const permission = await this.findOne(id);

    await this.db.delete(schema.permissions).where(eq(schema.permissions.id, id));

    return { message: `Permission '${permission.name}' deleted successfully` };
  }

  async getPermissionsByRole(roleId: string) {
    return await this.db
      .select({
        id: schema.permissions.id,
        name: schema.permissions.name,
        description: schema.permissions.description,
        guardName: schema.permissions.guardName,
      })
      .from(schema.roleHasPermissions)
      .innerJoin(
        schema.permissions,
        eq(schema.roleHasPermissions.permissionId, schema.permissions.id),
      )
      .where(eq(schema.roleHasPermissions.roleId, roleId))
      .orderBy(schema.permissions.name);
  }
}
