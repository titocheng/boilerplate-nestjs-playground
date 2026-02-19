# Database Seeding Scripts

This directory contains scripts for managing database data.

## Available Scripts

### Clean Database
Clears all data from all tables in the database. This is useful for starting fresh or resetting the database during development.

```bash
npm run seed:clean
```

**What it does:**
- Deletes all rows from all tables in the correct order (respecting foreign key constraints)
- Temporarily disables foreign key constraints to ensure clean deletion
- Re-enables constraints after clearing

**Tables cleared:**
1. `page_activity_logs` - Page activity logs
2. `auth_activity_logs` - Authentication activity logs
3. `mfa_verification_attempts` - MFA verification attempts
4. `mfa_backup_codes` - MFA backup codes
5. `mfa_tokens` - MFA tokens
6. `refresh_tokens` - Refresh tokens
7. `password_reset_tokens` - Password reset tokens
8. `email_verification_tokens` - Email verification tokens
9. `model_has_permissions` - Direct user permissions
10. `model_has_roles` - User role assignments
11. `role_has_permissions` - Role-permission assignments
12. `permissions` - Permissions
13. `roles` - Roles
14. `users` - Users

### Seed RBAC
Creates default roles and permissions for the RBAC system.

```bash
npm run seed:rbac
```

### Seed Users
Creates test users with different roles.

```bash
npm run seed:users
```

### Seed All
Runs both RBAC and user seeding scripts.

```bash
npm run seed:all
```

## Typical Workflow

### Reset Database to Fresh State
```bash
# Clear all data
npm run seed:clean

# Seed with initial data
npm run seed:all
```

### Quick Reset (One-liner)
```bash
npm run seed:clean && npm run seed:all
```

## Environment Variables

Make sure your `.env` file contains the `DATABASE_URL` variable:

```env
DATABASE_URL=postgresql://user:password@localhost:5432/database_name
```

## Important Notes

- ⚠️ **WARNING**: The `seed:clean` script will delete ALL data from your database. Use with caution!
- The scripts automatically handle foreign key constraints
- Scripts will exit with an error if `DATABASE_URL` is not set
- All scripts use `ts-node` for execution

## Test Accounts

After running `seed:users`, the following test accounts will be available:

| Email | Role | Password |
|-------|------|----------|
| super@admin.com | super_admin | Password@1 |
| admin@admin.com | admin | Password@1 |
| manager@manager.com | manager | Password@1 |
| user@user.com | user | Password@1 |
| john.doe@example.com | user | Password@1 |
| jane.smith@example.com | manager | Password@1 |

