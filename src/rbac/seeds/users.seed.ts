import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../../drizzle/schema';
import { randomUUID } from 'crypto';
import { eq, and } from 'drizzle-orm';
import { config } from 'dotenv';
import * as bcrypt from 'bcrypt';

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

// Default password for all test users
const DEFAULT_PASSWORD = 'Password@1';

// Test users for each role
const TEST_USERS = [
  {
    email: 'super@admin.com',
    firstName: 'Super',
    lastName: 'Admin',
    roleName: 'super_admin',
  },
  {
    email: 'admin@admin.com',
    firstName: 'Admin',
    lastName: 'User',
    roleName: 'admin',
  },
  {
    email: 'manager@manager.com',
    firstName: 'Manager',
    lastName: 'User',
    roleName: 'manager',
  },
  {
    email: 'user@user.com',
    firstName: 'Regular',
    lastName: 'User',
    roleName: 'user',
  },
  // Additional users for testing multiple users per role
  {
    email: 'john.doe@example.com',
    firstName: 'John',
    lastName: 'Doe',
    roleName: 'user',
  },
  {
    email: 'jane.smith@example.com',
    firstName: 'Jane',
    lastName: 'Smith',
    roleName: 'manager',
  },
];

async function hashPassword(password: string): Promise<string> {
  const saltRounds = 10;
  return bcrypt.hash(password, saltRounds);
}

async function seed() {
  console.log('🌱 Seeding test users...');
  console.log(`   Default password for all users: ${DEFAULT_PASSWORD}\n`);

  try {
    const now = new Date();
    const hashedPassword = await hashPassword(DEFAULT_PASSWORD);

    // Get all roles
    const roles = await db.select().from(schema.roles);

    if (roles.length === 0) {
      console.error('❌ No roles found. Please run seed:rbac first.');
      process.exit(1);
    }

    const roleMap = new Map(roles.map((r) => [r.name, r.id]));

    let createdCount = 0;
    let skippedCount = 0;

    for (const testUser of TEST_USERS) {
      // Check if user already exists
      const existing = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.email, testUser.email))
        .limit(1);

      if (existing.length > 0) {
        console.log(`     ⏭️  User '${testUser.email}' already exists`);
        skippedCount++;

        // Ensure role is assigned even if user exists
        const userId = existing[0].id;
        const roleId = roleMap.get(testUser.roleName);

        if (roleId) {
          const hasRole = await db
            .select()
            .from(schema.modelHasRoles)
            .where(
              and(
                eq(schema.modelHasRoles.modelId, userId),
                eq(schema.modelHasRoles.roleId, roleId),
              ),
            )
            .limit(1);

          if (hasRole.length === 0) {
            await db.insert(schema.modelHasRoles).values({
              roleId,
              modelId: userId,
              modelType: 'User',
            });
            console.log(`     ✅ Assigned '${testUser.roleName}' role to existing user`);
          }
        }
        continue;
      }

      // Get role ID
      const roleId = roleMap.get(testUser.roleName);

      if (!roleId) {
        console.error(`     ❌ Role '${testUser.roleName}' not found for user '${testUser.email}'`);
        continue;
      }

      // Create user
      const userId = randomUUID();

      await db.insert(schema.users).values({
        id: userId,
        email: testUser.email,
        password: hashedPassword,
        firstName: testUser.firstName,
        lastName: testUser.lastName,
        isEmailVerified: true, // Pre-verified for testing
        isActive: true,
        mfaEnabled: false,
        mfaMethod: 'NONE',
        totpVerified: false,
        emailMfaEnabled: false,
        createdAt: now,
        updatedAt: now,
      });

      // Assign RBAC role
      await db.insert(schema.modelHasRoles).values({
        roleId,
        modelId: userId,
        modelType: 'User',
      });

      console.log(`     ✅ Created user '${testUser.email}' with role '${testUser.roleName}'`);
      createdCount++;
    }

    console.log('\n✅ User seeding completed successfully!');
    console.log('\n📊 Summary:');
    console.log(`   - Created: ${createdCount} users`);
    console.log(`   - Skipped: ${skippedCount} users (already existed)`);
    console.log(`   - Default password: ${DEFAULT_PASSWORD}`);

    console.log('\n📋 Test Accounts:');
    console.log('   ┌─────────────────────────────┬───────────────┬─────────────────┐');
    console.log('   │ Email                       │ Role          │ Password        │');
    console.log('   ├─────────────────────────────┼───────────────┼─────────────────┤');
    for (const user of TEST_USERS) {
      const email = user.email.padEnd(27);
      const role = user.roleName.padEnd(13);
      console.log(`   │ ${email} │ ${role} │ ${DEFAULT_PASSWORD} │`);
    }
    console.log('   └─────────────────────────────┴───────────────┴─────────────────┘');
  } catch (error) {
    console.error('❌ Error seeding users:', error);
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
