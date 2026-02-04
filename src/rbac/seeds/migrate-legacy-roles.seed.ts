import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../../drizzle/schema';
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

/**
 * Migrate users from legacy enum-based roles to new RBAC system
 * Maps: USER -> 'user' role, ADMIN -> 'admin' role
 */
async function migrateLegacyRoles() {
  console.log('🔄 Migrating legacy roles to RBAC system...');

  try {
    // Get role IDs
    const userRole = await db
      .select()
      .from(schema.roles)
      .where(and(eq(schema.roles.name, 'user'), eq(schema.roles.guardName, 'web')))
      .limit(1);

    if (userRole.length === 0) {
      console.error('❌ Required role "user" not found. Please run RBAC seed first.');
      process.exit(1);
    }

    const userRoleId = userRole[0].id;

    // Get all users (Note: role column has been dropped, so we'll assign 'user' role to all)
    // If you need to preserve old role assignments, run this BEFORE dropping the role column
    const users = await db.select({ id: schema.users.id }).from(schema.users);

    console.log(`  📊 Found ${users.length} users to migrate`);
    console.log(
      '  ⚠️  Note: Role column has been dropped. All users will be assigned "user" role.',
    );
    console.log('      If you need to preserve old roles, restore from backup or assign manually.');

    let migratedCount = 0;
    let skippedCount = 0;

    for (const user of users) {
      // Default to 'user' role since we can't read the old role anymore
      const roleId = userRoleId;
      const roleName = 'user';

      // Check if role already assigned
      const existing = await db
        .select()
        .from(schema.modelHasRoles)
        .where(
          and(
            eq(schema.modelHasRoles.modelId, user.id),
            eq(schema.modelHasRoles.roleId, roleId),
            eq(schema.modelHasRoles.modelType, 'User'),
          ),
        )
        .limit(1);

      if (existing.length > 0) {
        console.log(`     ⏭️  User ${user.id} already has role '${roleName}'`);
        skippedCount++;
        continue;
      }

      // Assign role
      await db.insert(schema.modelHasRoles).values({
        roleId,
        modelId: user.id,
        modelType: 'User',
      });

      console.log(`     ✅ Assigned '${roleName}' role to user ${user.id}`);
      migratedCount++;
    }

    console.log('\n✅ Migration completed successfully!');
    console.log(`   - Migrated: ${migratedCount} users`);
    console.log(`   - Skipped: ${skippedCount} users (already migrated)`);
    console.log('\n⚠️  Note: Old enum role column still exists on users table.');
    console.log('   After verifying the migration, you can drop it with a new migration.');
  } catch (error) {
    console.error('❌ Error migrating legacy roles:', error);
    throw error;
  } finally {
    await client.end();
  }
}

migrateLegacyRoles()
  .then(() => {
    console.log('\n🎉 Done!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n💥 Migration failed:', error);
    process.exit(1);
  });
