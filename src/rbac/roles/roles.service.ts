import { Injectable, Inject, NotFoundException, ConflictException } from '@nestjs/common';
import { eq, and, inArray } from 'drizzle-orm';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../../drizzle/schema';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { randomUUID } from 'crypto';

@Injectable()
export class RolesService {
  constructor(
    @Inject('DRIZZLE_DB')
    private db: PostgresJsDatabase<typeof schema>,
  ) {}

  async create(createRoleDto: CreateRoleDto) {
    const { name, guardName = 'web', description } = createRoleDto;

    // Check if role already exists
    const existing = await this.db
      .select()
      .from(schema.roles)
      .where(and(eq(schema.roles.name, name.toLowerCase()), eq(schema.roles.guardName, guardName)))
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException(`Role '${name}' already exists`);
    }

    const roleId = randomUUID();
    const now = new Date();

    await this.db.insert(schema.roles).values({
      id: roleId,
      name: name.toLowerCase(),
      guardName,
      description,
      createdAt: now,
      updatedAt: now,
    });

    return this.findOne(roleId);
  }

  async findAll(guardName: string = 'web') {
    return await this.db
      .select()
      .from(schema.roles)
      .where(eq(schema.roles.guardName, guardName))
      .orderBy(schema.roles.name);
  }

  async findOne(id: string) {
    const role = await this.db.select().from(schema.roles).where(eq(schema.roles.id, id)).limit(1);

    if (role.length === 0) {
      throw new NotFoundException(`Role with ID '${id}' not found`);
    }

    return role[0];
  }

  async findByName(name: string, guardName: string = 'web') {
    const role = await this.db
      .select()
      .from(schema.roles)
      .where(and(eq(schema.roles.name, name.toLowerCase()), eq(schema.roles.guardName, guardName)))
      .limit(1);

    if (role.length === 0) {
      throw new NotFoundException(`Role '${name}' not found`);
    }

    return role[0];
  }

  async update(id: string, updateRoleDto: UpdateRoleDto) {
    await this.findOne(id); // Verify role exists

    const updateData: any = {
      updatedAt: new Date(),
    };

    if (updateRoleDto.name) {
      updateData.name = updateRoleDto.name.toLowerCase();
    }

    if (updateRoleDto.description !== undefined) {
      updateData.description = updateRoleDto.description;
    }

    await this.db.update(schema.roles).set(updateData).where(eq(schema.roles.id, id));

    return this.findOne(id);
  }

  async remove(id: string) {
    const role = await this.findOne(id);
    const roleName = role.name;

    await this.db.delete(schema.roles).where(eq(schema.roles.id, id));

    return { message: `Role '${roleName}' deleted successfully` };
  }

  async assignPermissionsToRole(roleId: string, permissionIds: string[]) {
    await this.findOne(roleId); // Verify role exists

    // Verify all permissions exist
    const permissions = await this.db
      .select()
      .from(schema.permissions)
      .where(inArray(schema.permissions.id, permissionIds));

    if (permissions.length !== permissionIds.length) {
      throw new NotFoundException('One or more permissions not found');
    }

    // Remove existing permissions
    await this.db
      .delete(schema.roleHasPermissions)
      .where(eq(schema.roleHasPermissions.roleId, roleId));

    // Assign new permissions
    if (permissionIds.length > 0) {
      await this.db.insert(schema.roleHasPermissions).values(
        permissionIds.map((permissionId) => ({
          roleId,
          permissionId,
        })),
      );
    }

    return this.getRoleWithPermissions(roleId);
  }

  async getRoleWithPermissions(roleId: string) {
    const role = await this.findOne(roleId);

    const permissions = await this.db
      .select({
        id: schema.permissions.id,
        name: schema.permissions.name,
        description: schema.permissions.description,
      })
      .from(schema.roleHasPermissions)
      .innerJoin(
        schema.permissions,
        eq(schema.roleHasPermissions.permissionId, schema.permissions.id),
      )
      .where(eq(schema.roleHasPermissions.roleId, roleId));

    return {
      ...role,
      permissions,
    };
  }
}
