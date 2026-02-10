import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PermissionRepository } from '../../repositories/permission.repository';
import { RoleRepository } from '../../repositories/role.repository';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { randomUUID } from 'crypto';

@Injectable()
export class PermissionsService {
  constructor(
    private permissionRepository: PermissionRepository,
    private roleRepository: RoleRepository,
  ) {}

  async create(createPermissionDto: CreatePermissionDto) {
    const { name, guardName = 'web', description } = createPermissionDto;

    // Check if permission already exists
    const existing = await this.permissionRepository.findByName(name, guardName);

    if (existing) {
      throw new ConflictException(`Permission '${name}' already exists`);
    }

    const permissionId = randomUUID();

    await this.permissionRepository.create({
      id: permissionId,
      name,
      guardName,
      description,
    });

    return this.findOne(permissionId);
  }

  async findAll(guardName: string = 'web') {
    return await this.permissionRepository.findAll(guardName);
  }

  async findOne(id: string) {
    const permission = await this.permissionRepository.findById(id);

    if (!permission) {
      throw new NotFoundException(`Permission with ID '${id}' not found`);
    }

    return permission;
  }

  async findByName(name: string, guardName: string = 'web') {
    const permission = await this.permissionRepository.findByName(name, guardName);

    if (!permission) {
      throw new NotFoundException(`Permission '${name}' not found`);
    }

    return permission;
  }

  async remove(id: string) {
    const permission = await this.findOne(id);

    await this.permissionRepository.delete(id);

    return { message: `Permission '${permission.name}' deleted successfully` };
  }

  async getPermissionsByRole(roleId: string) {
    return await this.roleRepository.getPermissions(roleId);
  }
}
