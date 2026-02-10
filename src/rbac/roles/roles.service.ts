import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { RoleRepository } from '../../repositories/role.repository';
import { PermissionRepository } from '../../repositories/permission.repository';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { randomUUID } from 'crypto';

@Injectable()
export class RolesService {
  constructor(
    private roleRepository: RoleRepository,
    private permissionRepository: PermissionRepository,
  ) {}

  async create(createRoleDto: CreateRoleDto) {
    const { name, guardName = 'web', description } = createRoleDto;

    // Check if role already exists
    const existing = await this.roleRepository.findByName(name, guardName);

    if (existing) {
      throw new ConflictException(`Role '${name}' already exists`);
    }

    const roleId = randomUUID();

    await this.roleRepository.create({
      id: roleId,
      name,
      guardName,
      description,
    });

    return this.findOne(roleId);
  }

  async findAll(guardName: string = 'web') {
    return await this.roleRepository.findAll(guardName);
  }

  async findOne(id: string) {
    const role = await this.roleRepository.findById(id);

    if (!role) {
      throw new NotFoundException(`Role with ID '${id}' not found`);
    }

    return role;
  }

  async findByName(name: string, guardName: string = 'web') {
    const role = await this.roleRepository.findByName(name, guardName);

    if (!role) {
      throw new NotFoundException(`Role '${name}' not found`);
    }

    return role;
  }

  async update(id: string, updateRoleDto: UpdateRoleDto) {
    await this.findOne(id); // Verify role exists

    await this.roleRepository.update(id, updateRoleDto);

    return this.findOne(id);
  }

  async remove(id: string) {
    const role = await this.findOne(id);
    const roleName = role.name;

    await this.roleRepository.delete(id);

    return { message: `Role '${roleName}' deleted successfully` };
  }

  async assignPermissionsToRole(roleId: string, permissionIds: string[]) {
    await this.findOne(roleId); // Verify role exists

    // Verify all permissions exist
    const permissions = await this.permissionRepository.findByIds(permissionIds);

    if (permissions.length !== permissionIds.length) {
      throw new NotFoundException('One or more permissions not found');
    }

    // Assign permissions (removes existing)
    await this.roleRepository.assignPermissions(roleId, permissionIds);

    return this.getRoleWithPermissions(roleId);
  }

  async getRoleWithPermissions(roleId: string) {
    return await this.roleRepository.getRoleWithPermissions(roleId);
  }
}
