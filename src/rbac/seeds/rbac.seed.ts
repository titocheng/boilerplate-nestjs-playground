import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../../drizzle/schema';
import { randomUUID } from 'crypto';
import { eq, and } from 'drizzle-orm';
import { config } from 'dotenv';
import { Roles } from '../constants/roles';
import { Permissions } from '../constants/permissions';

// Load environment variables
config();

// eslint-disable-next-line @typescript-eslint/no-var-requires
const postgres = require('postgres');

const connectionString = process.env.DATABASE_URL || '';

if (!connectionString) {
  console.error('❌ DATABASE_URL is not set in environment variables');
  console.error('   Please ensure your .env file contains DATABASE_URL');
  process.exit(1);
}

const client = postgres(connectionString);
const db = drizzle(client, { schema });

// Default roles (using constants for consistency)
const DEFAULT_ROLES = [
  {
    name: Roles.SUPER_ADMIN,
    description: 'Super Administrator with all permissions',
    guardName: 'web',
  },
  {
    name: Roles.ADMIN,
    description: 'Administrator with most permissions',
    guardName: 'web',
  },
  {
    name: Roles.MANAGER,
    description: 'Manager with moderate permissions',
    guardName: 'web',
  },
  {
    name: Roles.USER,
    description: 'Regular user with basic permissions',
    guardName: 'web',
  },
];

// Default permissions (using constants for consistency)
const DEFAULT_PERMISSIONS = [
  // User permissions
  { name: Permissions.USERS_VIEW, description: 'View all users', guardName: 'web' },
  { name: Permissions.USERS_VIEW_OWN, description: 'View own profile', guardName: 'web' },
  { name: Permissions.USERS_CREATE, description: 'Create new users', guardName: 'web' },
  { name: Permissions.USERS_UPDATE, description: 'Update any user', guardName: 'web' },
  { name: Permissions.USERS_UPDATE_OWN, description: 'Update own profile', guardName: 'web' },
  { name: Permissions.USERS_DELETE, description: 'Delete users', guardName: 'web' },

  // Role permissions
  { name: Permissions.ROLES_VIEW, description: 'View all roles', guardName: 'web' },
  { name: Permissions.ROLES_CREATE, description: 'Create new roles', guardName: 'web' },
  { name: Permissions.ROLES_UPDATE, description: 'Update roles', guardName: 'web' },
  { name: Permissions.ROLES_DELETE, description: 'Delete roles', guardName: 'web' },
  { name: Permissions.ROLES_ASSIGN, description: 'Assign roles to users', guardName: 'web' },

  // Permission permissions
  { name: Permissions.PERMISSIONS_VIEW, description: 'View all permissions', guardName: 'web' },
  { name: Permissions.PERMISSIONS_CREATE, description: 'Create new permissions', guardName: 'web' },
  { name: Permissions.PERMISSIONS_DELETE, description: 'Delete permissions', guardName: 'web' },
  {
    name: Permissions.PERMISSIONS_ASSIGN,
    description: 'Assign permissions to roles',
    guardName: 'web',
  },

  // MFA permissions
  { name: Permissions.MFA_MANAGE, description: 'Manage MFA for all users', guardName: 'web' },
  { name: Permissions.MFA_MANAGE_OWN, description: 'Manage own MFA settings', guardName: 'web' },

  // Auth permissions
  {
    name: Permissions.LOGOUT_ALL,
    description: 'Logout all users from all devices',
    guardName: 'web',
  },

  // Activity Logger permissions
  { name: Permissions.ACTIVITY_VIEW, description: 'View all activity logs', guardName: 'web' },
  { name: Permissions.ACTIVITY_VIEW_OWN, description: 'View own activity logs', guardName: 'web' },
  { name: Permissions.ACTIVITY_EXPORT, description: 'Export activity logs', guardName: 'web' },
  { name: Permissions.ACTIVITY_DELETE, description: 'Delete old activity logs', guardName: 'web' },
];

// Role-Permission mappings (using constants for consistency)
const ROLE_PERMISSION_MAPPING = {
  [Roles.SUPER_ADMIN]: [
    // All permissions
    Permissions.USERS_VIEW,
    Permissions.USERS_VIEW_OWN,
    Permissions.USERS_CREATE,
    Permissions.USERS_UPDATE,
    Permissions.USERS_UPDATE_OWN,
    Permissions.USERS_DELETE,

    Permissions.ROLES_VIEW,
    Permissions.ROLES_CREATE,
    Permissions.ROLES_UPDATE,
    Permissions.ROLES_DELETE,
    Permissions.ROLES_ASSIGN,

    Permissions.PERMISSIONS_VIEW,
    Permissions.PERMISSIONS_CREATE,
    Permissions.PERMISSIONS_DELETE,
    Permissions.PERMISSIONS_ASSIGN,

    Permissions.MFA_MANAGE,
    Permissions.MFA_MANAGE_OWN,

    Permissions.LOGOUT_ALL,

    Permissions.ACTIVITY_VIEW,
    Permissions.ACTIVITY_VIEW_OWN,
    Permissions.ACTIVITY_EXPORT,
    Permissions.ACTIVITY_DELETE,
  ],
  [Roles.ADMIN]: [
    Permissions.USERS_VIEW,
    Permissions.USERS_VIEW_OWN,
    Permissions.USERS_CREATE,
    Permissions.USERS_UPDATE,
    Permissions.USERS_UPDATE_OWN,
    Permissions.USERS_DELETE,

    Permissions.ROLES_VIEW,

    Permissions.PERMISSIONS_VIEW,

    Permissions.MFA_MANAGE,
    Permissions.MFA_MANAGE_OWN,

    Permissions.ACTIVITY_VIEW,
    Permissions.ACTIVITY_VIEW_OWN,
  ],
  [Roles.MANAGER]: [
    Permissions.USERS_VIEW,
    Permissions.USERS_VIEW_OWN,
    Permissions.USERS_UPDATE_OWN,

    Permissions.ROLES_VIEW,

    Permissions.PERMISSIONS_VIEW,

    Permissions.MFA_MANAGE_OWN,
  ],
  [Roles.USER]: [
    Permissions.USERS_VIEW_OWN,
    Permissions.USERS_UPDATE_OWN,
    Permissions.MFA_MANAGE_OWN,
    Permissions.ACTIVITY_VIEW_OWN,
  ],
};

async function seed() {
  console.log('🌱 Seeding RBAC tables...');

  try {
    const now = new Date();

    // Seed Roles
    console.log('  📝 Creating roles...');
    const createdRoles: { [key: string]: string } = {};

    for (const role of DEFAULT_ROLES) {
      const existing = await db
        .select()
        .from(schema.roles)
        .where(and(eq(schema.roles.name, role.name), eq(schema.roles.guardName, role.guardName)))
        .limit(1);

      if (existing.length > 0) {
        console.log(`     ✓ Role '${role.name}' already exists`);
        createdRoles[role.name] = existing[0].id;
      } else {
        const roleId = randomUUID();
        await db.insert(schema.roles).values({
          id: roleId,
          name: role.name,
          guardName: role.guardName,
          description: role.description,
          createdAt: now,
          updatedAt: now,
        });
        createdRoles[role.name] = roleId;
        console.log(`     ✅ Created role '${role.name}'`);
      }
    }

    // Seed Permissions
    console.log('\n  📝 Creating permissions...');
    const createdPermissions: { [key: string]: string } = {};

    for (const permission of DEFAULT_PERMISSIONS) {
      const existing = await db
        .select()
        .from(schema.permissions)
        .where(
          and(
            eq(schema.permissions.name, permission.name),
            eq(schema.permissions.guardName, permission.guardName),
          ),
        )
        .limit(1);

      if (existing.length > 0) {
        console.log(`     ✓ Permission '${permission.name}' already exists`);
        createdPermissions[permission.name] = existing[0].id;
      } else {
        const permissionId = randomUUID();
        await db.insert(schema.permissions).values({
          id: permissionId,
          name: permission.name,
          guardName: permission.guardName,
          description: permission.description,
          createdAt: now,
          updatedAt: now,
        });
        createdPermissions[permission.name] = permissionId;
        console.log(`     ✅ Created permission '${permission.name}'`);
      }
    }

    // Assign Permissions to Roles
    console.log('\n  📝 Assigning permissions to roles...');

    for (const [roleName, permissionNames] of Object.entries(ROLE_PERMISSION_MAPPING)) {
      const roleId = createdRoles[roleName];

      // Remove existing assignments for this role
      await db
        .delete(schema.roleHasPermissions)
        .where(eq(schema.roleHasPermissions.roleId, roleId));

      const assignments = permissionNames.map((permissionName) => ({
        roleId,
        permissionId: createdPermissions[permissionName],
      }));

      await db.insert(schema.roleHasPermissions).values(assignments);

      console.log(`     ✅ Assigned ${permissionNames.length} permissions to '${roleName}'`);
    }

    console.log('\n✅ RBAC seeding completed successfully!');
    console.log('\n📊 Summary:');
    console.log(`   - Roles: ${DEFAULT_ROLES.length}`);
    console.log(`   - Permissions: ${DEFAULT_PERMISSIONS.length}`);
    console.log(`   - Assignments: ${Object.values(ROLE_PERMISSION_MAPPING).flat().length}`);
  } catch (error) {
    console.error('❌ Error seeding RBAC:', error);
    throw error;
  } finally {
    await client.end();
  }
}

seed()
  .then(() => {
    console.log('\n🎉 Done!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n💥 Seeding failed:', error);
    process.exit(1);
  });
