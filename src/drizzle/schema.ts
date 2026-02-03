import { pgTable, pgEnum, text, varchar, boolean, timestamp, index } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// Enums
export const userRoleEnum = pgEnum('user_role', ['USER', 'ADMIN']);
export const mfaMethodEnum = pgEnum('mfa_method', ['NONE', 'TOTP', 'EMAIL']);

// Type exports
export type UserRole = 'USER' | 'ADMIN';
export type MfaMethod = 'NONE' | 'TOTP' | 'EMAIL';

// Enum objects (for runtime use)
export const UserRole = {
  USER: 'USER' as const,
  ADMIN: 'ADMIN' as const,
};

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
  role: userRoleEnum('role').default('USER').notNull(),
  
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
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Password reset tokens table
export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: text('id').primaryKey(),
  token: varchar('token', { length: 255 }).notNull().unique(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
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
export const mfaBackupCodes = pgTable('mfa_backup_codes', {
  id: text('id').primaryKey(),
  code: text('code').notNull(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  used: boolean('used').default(false).notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  userIdIdx: index('mfa_backup_codes_user_id_idx').on(table.userId),
}));

// MFA verification attempts table
export const mfaVerificationAttempts = pgTable('mfa_verification_attempts', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  attemptType: mfaMethodEnum('attempt_type').notNull(),
  success: boolean('success').notNull(),
  ipAddress: varchar('ip_address', { length: 255 }),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  userIdCreatedAtIdx: index('mfa_verification_attempts_user_id_created_at_idx').on(table.userId, table.createdAt),
}));

// MFA tokens table
export const mfaTokens = pgTable('mfa_tokens', {
  id: text('id').primaryKey(),
  token: varchar('token', { length: 255 }).notNull().unique(),
  userId: text('user_id').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  used: boolean('used').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  refreshTokens: many(refreshTokens),
  passwordResets: many(passwordResetTokens),
  mfaBackupCodes: many(mfaBackupCodes),
  mfaVerificationAttempts: many(mfaVerificationAttempts),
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

