import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema';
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

// Tables in order of deletion (child tables first, then parent tables)
// This ensures foreign key constraints are respected
const TABLES_TO_CLEAR = [
  // Activity logs (depend on users)
  'page_activity_logs',
  'auth_activity_logs',

  // MFA related (depend on users)
  'mfa_verification_attempts',
  'mfa_backup_codes',
  'mfa_tokens',

  // Auth related (depend on users)
  'refresh_tokens',
  'password_reset_tokens',
  'email_verification_tokens',

  // RBAC junction tables (depend on roles and permissions)
  'model_has_permissions',
  'model_has_roles',
  'role_has_permissions',

  // RBAC main tables
  'permissions',
  'roles',

  // Users table (last, as many tables depend on it)
  'users',
];

async function clearDatabase() {
  console.log('🧹 Clearing database...');
  console.log('⚠️  WARNING: This will delete ALL data from all tables!\n');

  try {
    // Disable foreign key constraints temporarily
    console.log('  🔓 Disabling foreign key constraints...');
    await client`SET session_replication_role = 'replica';`;

    // Clear each table
    for (const tableName of TABLES_TO_CLEAR) {
      console.log(`  🗑️  Clearing table '${tableName}'...`);
      
      const result = await client.unsafe(`DELETE FROM ${tableName};`);
      
      // Get the count of deleted rows
      const count = result.count || 0;
      console.log(`     ✅ Deleted ${count} rows from '${tableName}'`);
    }

    // Re-enable foreign key constraints
    console.log('\n  🔒 Re-enabling foreign key constraints...');
    await client`SET session_replication_role = 'origin';`;

    console.log('\n✅ Database cleared successfully!');
    console.log('\n📊 Summary:');
    console.log(`   - Tables cleared: ${TABLES_TO_CLEAR.length}`);
    console.log('\n💡 Tip: Run "npm run seed:all" to populate the database with initial data');
  } catch (error) {
    console.error('❌ Error clearing database:', error);
    throw error;
  } finally {
    await client.end();
  }
}

clearDatabase()
  .then(() => {
    console.log('\n🎉 Done!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n💥 Database clearing failed:', error);
    process.exit(1);
  });

