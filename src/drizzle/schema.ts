import {
  pgTable,
  pgEnum,
  text,
  varchar,
  boolean,
  timestamp,
  index,
  primaryKey,
  integer,
  jsonb,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// Enums
export const mfaMethodEnum = pgEnum('mfa_method', ['NONE', 'TOTP', 'EMAIL']);

// Type exports
export type MfaMethod = 'NONE' | 'TOTP' | 'EMAIL';

// Enum objects (for runtime use)
export const MfaMethod = {
  NONE: 'NONE' as const,
  TOTP: 'TOTP' as const,
  EMAIL: 'EMAIL' as const,
};

// Users table
export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  password: varchar('password', { length: 255 }).notNull(),
  firstName: varchar('first_name', { length: 255 }),
  lastName: varchar('last_name', { length: 255 }),
  isEmailVerified: boolean('is_email_verified').default(false).notNull(),
  isActive: boolean('is_active').default(true).notNull(),

  // MFA fields
  mfaEnabled: boolean('mfa_enabled').default(false).notNull(),
  mfaMethod: mfaMethodEnum('mfa_method').default('NONE').notNull(),
  totpSecret: text('totp_secret'),
  totpVerified: boolean('totp_verified').default(false).notNull(),
  emailMfaEnabled: boolean('email_mfa_enabled').default(false).notNull(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Refresh tokens table
export const refreshTokens = pgTable('refresh_tokens', {
  id: text('id').primaryKey(),
  token: varchar('token', { length: 255 }).notNull().unique(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Password reset tokens table
export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: text('id').primaryKey(),
  token: varchar('token', { length: 255 }).notNull().unique(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at').notNull(),
  used: boolean('used').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Email verification tokens table
export const emailVerificationTokens = pgTable('email_verification_tokens', {
  id: text('id').primaryKey(),
  token: varchar('token', { length: 255 }).notNull().unique(),
  email: varchar('email', { length: 255 }).notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  used: boolean('used').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// MFA backup codes table
export const mfaBackupCodes = pgTable(
  'mfa_backup_codes',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    used: boolean('used').default(false).notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdIdx: index('mfa_backup_codes_user_id_idx').on(table.userId),
  }),
);

// MFA verification attempts table
export const mfaVerificationAttempts = pgTable(
  'mfa_verification_attempts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    attemptType: mfaMethodEnum('attempt_type').notNull(),
    success: boolean('success').notNull(),
    ipAddress: varchar('ip_address', { length: 255 }),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdCreatedAtIdx: index('mfa_verification_attempts_user_id_created_at_idx').on(
      table.userId,
      table.createdAt,
    ),
  }),
);

// MFA tokens table
export const mfaTokens = pgTable('mfa_tokens', {
  id: text('id').primaryKey(),
  token: varchar('token', { length: 255 }).notNull().unique(),
  userId: text('user_id').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  used: boolean('used').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================
// RBAC Tables
// ============================================

// Roles table
export const roles = pgTable(
  'roles',
  {
    id: text('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    guardName: varchar('guard_name', { length: 255 }).notNull().default('web'),
    description: text('description'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    nameGuardNameIdx: index('roles_name_guard_name_idx').on(table.name, table.guardName),
  }),
);

// Permissions table
export const permissions = pgTable(
  'permissions',
  {
    id: text('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    guardName: varchar('guard_name', { length: 255 }).notNull().default('web'),
    description: text('description'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    nameGuardNameIdx: index('permissions_name_guard_name_idx').on(table.name, table.guardName),
  }),
);

// Role has permissions (junction table)
export const roleHasPermissions = pgTable(
  'role_has_permissions',
  {
    roleId: text('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: text('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.roleId, table.permissionId] }),
    permissionIdIdx: index('role_has_permissions_permission_id_idx').on(table.permissionId),
  }),
);

// Model has roles (user-role assignment)
export const modelHasRoles = pgTable(
  'model_has_roles',
  {
    roleId: text('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    modelType: varchar('model_type', { length: 255 }).notNull().default('User'),
    modelId: text('model_id').notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.roleId, table.modelId, table.modelType] }),
    modelIdModelTypeIdx: index('model_has_roles_model_id_model_type_idx').on(
      table.modelId,
      table.modelType,
    ),
    roleIdIdx: index('model_has_roles_role_id_idx').on(table.roleId),
  }),
);

// Model has permissions (direct user permissions)
export const modelHasPermissions = pgTable(
  'model_has_permissions',
  {
    permissionId: text('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
    modelType: varchar('model_type', { length: 255 }).notNull().default('User'),
    modelId: text('model_id').notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.permissionId, table.modelId, table.modelType] }),
    modelIdModelTypeIdx: index('model_has_permissions_model_id_model_type_idx').on(
      table.modelId,
      table.modelType,
    ),
  }),
);

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  refreshTokens: many(refreshTokens),
  passwordResets: many(passwordResetTokens),
  mfaBackupCodes: many(mfaBackupCodes),
  mfaVerificationAttempts: many(mfaVerificationAttempts),
  authActivityLogs: many(authActivityLogs),
  pageActivityLogs: many(pageActivityLogs),
  organizationsAsCreator: many(organizations, { relationName: 'created_by' }),
  organizationMemberships: many(organizationMembers),
  sentInvitations: many(organizationInvitations),
}));

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
  user: one(users, {
    fields: [refreshTokens.userId],
    references: [users.id],
  }),
}));

export const passwordResetTokensRelations = relations(passwordResetTokens, ({ one }) => ({
  user: one(users, {
    fields: [passwordResetTokens.userId],
    references: [users.id],
  }),
}));

export const mfaBackupCodesRelations = relations(mfaBackupCodes, ({ one }) => ({
  user: one(users, {
    fields: [mfaBackupCodes.userId],
    references: [users.id],
  }),
}));

export const mfaVerificationAttemptsRelations = relations(mfaVerificationAttempts, ({ one }) => ({
  user: one(users, {
    fields: [mfaVerificationAttempts.userId],
    references: [users.id],
  }),
}));

// RBAC Relations
export const rolesRelations = relations(roles, ({ many }) => ({
  roleHasPermissions: many(roleHasPermissions),
  modelHasRoles: many(modelHasRoles),
}));

export const permissionsRelations = relations(permissions, ({ many }) => ({
  roleHasPermissions: many(roleHasPermissions),
  modelHasPermissions: many(modelHasPermissions),
}));

export const roleHasPermissionsRelations = relations(roleHasPermissions, ({ one }) => ({
  role: one(roles, {
    fields: [roleHasPermissions.roleId],
    references: [roles.id],
  }),
  permission: one(permissions, {
    fields: [roleHasPermissions.permissionId],
    references: [permissions.id],
  }),
}));

export const modelHasRolesRelations = relations(modelHasRoles, ({ one }) => ({
  role: one(roles, {
    fields: [modelHasRoles.roleId],
    references: [roles.id],
  }),
}));

export const modelHasPermissionsRelations = relations(modelHasPermissions, ({ one }) => ({
  permission: one(permissions, {
    fields: [modelHasPermissions.permissionId],
    references: [permissions.id],
  }),
}));

// ============================================
// Organization Tables
// ============================================

// Organizations table
export const organizations = pgTable(
  'organizations',
  {
    id: text('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    description: text('description'),
    logoUrl: varchar('logo_url', { length: 2048 }),
    website: varchar('website', { length: 2048 }),
    isActive: boolean('is_active').default(true).notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    slugIdx: index('organizations_slug_idx').on(table.slug),
    createdByIdx: index('organizations_created_by_idx').on(table.createdBy),
  }),
);

// Type exports
export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;

// Organization members junction table (many-to-many relationship)
export const organizationMembers = pgTable(
  'organization_members',
  {
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: varchar('role', { length: 50 }).notNull(),
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.organizationId, table.userId] }),
    userIdIdx: index('organization_members_user_id_idx').on(table.userId),
    roleIdx: index('organization_members_role_idx').on(table.role),
  }),
);

// Type exports
export type OrganizationMember = typeof organizationMembers.$inferSelect;
export type NewOrganizationMember = typeof organizationMembers.$inferInsert;

// Organization invitations table
export const organizationInvitations = pgTable(
  'organization_invitations',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    email: varchar('email', { length: 255 }).notNull(),
    token: varchar('token', { length: 255 }).notNull().unique(),
    role: varchar('role', { length: 50 }).notNull(),
    invitedBy: text('invited_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at').notNull(),
    used: boolean('used').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    organizationIdIdx: index('organization_invitations_organization_id_idx').on(
      table.organizationId,
    ),
    emailIdx: index('organization_invitations_email_idx').on(table.email),
    tokenIdx: index('organization_invitations_token_idx').on(table.token),
  }),
);

// Type exports
export type OrganizationInvitation = typeof organizationInvitations.$inferSelect;
export type NewOrganizationInvitation = typeof organizationInvitations.$inferInsert;

// Organization relations
export const organizationsRelations = relations(organizations, ({ one, many }) => ({
  createdBy: one(users, {
    fields: [organizations.createdBy],
    references: [users.id],
  }),
  members: many(organizationMembers),
  invitations: many(organizationInvitations),
}));

export const organizationMembersRelations = relations(organizationMembers, ({ one }) => ({
  organization: one(organizations, {
    fields: [organizationMembers.organizationId],
    references: [organizations.id],
  }),
  user: one(users, {
    fields: [organizationMembers.userId],
    references: [users.id],
  }),
}));

export const organizationInvitationsRelations = relations(organizationInvitations, ({ one }) => ({
  organization: one(organizations, {
    fields: [organizationInvitations.organizationId],
    references: [organizations.id],
  }),
  invitedBy: one(users, {
    fields: [organizationInvitations.invitedBy],
    references: [users.id],
  }),
}));

// ============================================
// Activity Logger Tables
// ============================================

// Activity log enums
export const authActivityEventEnum = pgEnum('auth_activity_event', [
  'LOGIN',
  'LOGIN_FAILED',
  'LOGOUT',
  'LOGOUT_ALL',
  'REGISTER',
  'MFA_CHALLENGE',
  'MFA_SUCCESS',
  'MFA_FAILURE',
  'PASSWORD_RESET_REQUEST',
  'PASSWORD_RESET_COMPLETE',
  'EMAIL_VERIFY',
  'TOKEN_REFRESH',
  'USER_CREATED',
  'ORGANIZATION_CREATED',
  'ORGANIZATION_UPDATED',
  'ORGANIZATION_DELETED',
  'ORGANIZATION_MEMBER_INVITED',
  'ORGANIZATION_MEMBER_JOINED',
  'ORGANIZATION_MEMBER_REMOVED',
  'ORGANIZATION_MEMBER_ROLE_UPDATED',
]);

export const authActivityStatusEnum = pgEnum('auth_activity_status', [
  'success',
  'failure',
  'blocked',
]);

// Type exports
export type AuthActivityEvent =
  | 'LOGIN'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'LOGOUT_ALL'
  | 'REGISTER'
  | 'MFA_CHALLENGE'
  | 'MFA_SUCCESS'
  | 'MFA_FAILURE'
  | 'PASSWORD_RESET_REQUEST'
  | 'PASSWORD_RESET_COMPLETE'
  | 'EMAIL_VERIFY'
  | 'TOKEN_REFRESH'
  | 'USER_CREATED'
  | 'ORGANIZATION_CREATED'
  | 'ORGANIZATION_UPDATED'
  | 'ORGANIZATION_DELETED'
  | 'ORGANIZATION_MEMBER_INVITED'
  | 'ORGANIZATION_MEMBER_JOINED'
  | 'ORGANIZATION_MEMBER_REMOVED'
  | 'ORGANIZATION_MEMBER_ROLE_UPDATED';

export type AuthActivityStatus = 'success' | 'failure' | 'blocked';

// Enum objects (for runtime use)
export const AuthActivityEvent = {
  LOGIN: 'LOGIN' as const,
  LOGIN_FAILED: 'LOGIN_FAILED' as const,
  LOGOUT: 'LOGOUT' as const,
  LOGOUT_ALL: 'LOGOUT_ALL' as const,
  REGISTER: 'REGISTER' as const,
  MFA_CHALLENGE: 'MFA_CHALLENGE' as const,
  MFA_SUCCESS: 'MFA_SUCCESS' as const,
  MFA_FAILURE: 'MFA_FAILURE' as const,
  PASSWORD_RESET_REQUEST: 'PASSWORD_RESET_REQUEST' as const,
  PASSWORD_RESET_COMPLETE: 'PASSWORD_RESET_COMPLETE' as const,
  EMAIL_VERIFY: 'EMAIL_VERIFY' as const,
  TOKEN_REFRESH: 'TOKEN_REFRESH' as const,
  USER_CREATED: 'USER_CREATED' as const,
  ORGANIZATION_CREATED: 'ORGANIZATION_CREATED' as const,
  ORGANIZATION_UPDATED: 'ORGANIZATION_UPDATED' as const,
  ORGANIZATION_DELETED: 'ORGANIZATION_DELETED' as const,
  ORGANIZATION_MEMBER_INVITED: 'ORGANIZATION_MEMBER_INVITED' as const,
  ORGANIZATION_MEMBER_JOINED: 'ORGANIZATION_MEMBER_JOINED' as const,
  ORGANIZATION_MEMBER_REMOVED: 'ORGANIZATION_MEMBER_REMOVED' as const,
  ORGANIZATION_MEMBER_ROLE_UPDATED: 'ORGANIZATION_MEMBER_ROLE_UPDATED' as const,
};

export const AuthActivityStatus = {
  SUCCESS: 'success' as const,
  FAILURE: 'failure' as const,
  BLOCKED: 'blocked' as const,
};

// Auth activity logs table
export const authActivityLogs = pgTable(
  'auth_activity_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    username: varchar('username', { length: 255 }),
    eventType: authActivityEventEnum('event_type').notNull(),
    loginType: varchar('login_type', { length: 50 }),
    status: authActivityStatusEnum('status').notNull(),
    attempts: integer('attempts').default(1).notNull(),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    location: varchar('location', { length: 255 }),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdCreatedAtIdx: index('auth_activity_logs_user_id_created_at_idx').on(
      table.userId,
      table.createdAt,
    ),
    eventTypeCreatedAtIdx: index('auth_activity_logs_event_type_created_at_idx').on(
      table.eventType,
      table.createdAt,
    ),
    ipAddressCreatedAtIdx: index('auth_activity_logs_ip_address_created_at_idx').on(
      table.ipAddress,
      table.createdAt,
    ),
    statusCreatedAtIdx: index('auth_activity_logs_status_created_at_idx').on(
      table.status,
      table.createdAt,
    ),
  }),
);

// Page activity logs table
export const pageActivityLogs = pgTable(
  'page_activity_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    method: varchar('method', { length: 10 }).notNull(),
    path: varchar('path', { length: 2048 }).notNull(),
    routeName: varchar('route_name', { length: 255 }),
    statusCode: integer('status_code').notNull(),
    responseTime: integer('response_time'),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    location: varchar('location', { length: 255 }),
    referrer: varchar('referrer', { length: 2048 }),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    pathCreatedAtIdx: index('page_activity_logs_path_created_at_idx').on(
      table.path,
      table.createdAt,
    ),
    userIdCreatedAtIdx: index('page_activity_logs_user_id_created_at_idx').on(
      table.userId,
      table.createdAt,
    ),
    createdAtIdx: index('page_activity_logs_created_at_idx').on(table.createdAt),
  }),
);

// Activity log relations
export const authActivityLogsRelations = relations(authActivityLogs, ({ one }) => ({
  user: one(users, {
    fields: [authActivityLogs.userId],
    references: [users.id],
  }),
}));

export const pageActivityLogsRelations = relations(pageActivityLogs, ({ one }) => ({
  user: one(users, {
    fields: [pageActivityLogs.userId],
    references: [users.id],
  }),
}));
