import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../../drizzle/schema';
import { randomUUID } from 'crypto';
import { eq, and } from 'drizzle-orm';
import { config } from 'dotenv';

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

// Default roles
const DEFAULT_ROLES = [
  {
    name: 'super_admin',
    description: 'Super Administrator with all permissions',
    guardName: 'web',
  },
  {
    name: 'admin',
    description: 'Administrator with most permissions',
    guardName: 'web',
  },
  {
    name: 'manager',
    description: 'Manager with moderate permissions',
    guardName: 'web',
  },
  {
    name: 'user',
    description: 'Regular user with basic permissions',
    guardName: 'web',
  },
];

// Default permissions grouped by resource
const DEFAULT_PERMISSIONS = [
  // User permissions
  { name: 'users.view', description: 'View all users', guardName: 'web' },
  { name: 'users.view_own', description: 'View own profile', guardName: 'web' },
  { name: 'users.create', description: 'Create new users', guardName: 'web' },
  { name: 'users.update', description: 'Update any user', guardName: 'web' },
  { name: 'users.update_own', description: 'Update own profile', guardName: 'web' },
  { name: 'users.delete', description: 'Delete users', guardName: 'web' },

  // Role permissions
  { name: 'roles.view', description: 'View all roles', guardName: 'web' },
  { name: 'roles.create', description: 'Create new roles', guardName: 'web' },
  { name: 'roles.update', description: 'Update roles', guardName: 'web' },
  { name: 'roles.delete', description: 'Delete roles', guardName: 'web' },
  { name: 'roles.assign', description: 'Assign roles to users', guardName: 'web' },

  // Permission permissions
  { name: 'permissions.view', description: 'View all permissions', guardName: 'web' },
  { name: 'permissions.create', description: 'Create new permissions', guardName: 'web' },
  { name: 'permissions.delete', description: 'Delete permissions', guardName: 'web' },
  { name: 'permissions.assign', description: 'Assign permissions to roles', guardName: 'web' },

  // MFA permissions
  { name: 'mfa.manage', description: 'Manage MFA for all users', guardName: 'web' },
  { name: 'mfa.manage_own', description: 'Manage own MFA settings', guardName: 'web' },

  // Logout permissions
  { name: 'logout.all', description: 'Logout all users from all devices', guardName: 'web' },
];

// Role-Permission mappings
const ROLE_PERMISSION_MAPPING = {
  super_admin: [
    // All permissions
    'users.view',
    'users.view_own',
    'users.create',
    'users.update',
    'users.update_own',
    'users.delete',

    'roles.view',
    'roles.create',
    'roles.update',
    'roles.delete',
    'roles.assign',

    'permissions.view',
    'permissions.create',
    'permissions.delete',
    'permissions.assign',

    'mfa.manage',
    'mfa.manage_own',

    'logout.all'
  ],
  admin: [
    'users.view',
    'users.view_own',
    'users.create',
    'users.update',
    'users.update_own',
    'users.delete',

    'roles.view',

    'permissions.view',

    'mfa.manage',
    'mfa.manage_own',
  ],
  manager: [
    'users.view',
    'users.view_own',
    'users.update_own',

    'roles.view',

    'permissions.view',

    'mfa.manage_own',
  ],
  user: ['users.view_own', 'users.update_own', 'mfa.manage_own'],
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
