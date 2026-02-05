/**
 * Type-safe role constants
 * These values must match the role names in the database
 */
export const Roles = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  MANAGER: 'manager',
  USER: 'user',
} as const;

// Type for role values
export type Role = (typeof Roles)[keyof typeof Roles];

// Array of all roles (useful for validation)
export const ALL_ROLES: Role[] = Object.values(Roles);
