/**
 * Type-safe permission constants
 * These values must match the permission names in the database
 */
export const Permissions = {
  // User permissions
  USERS_VIEW: 'users.view',
  USERS_VIEW_OWN: 'users.view_own',
  USERS_CREATE: 'users.create',
  USERS_UPDATE: 'users.update',
  USERS_UPDATE_OWN: 'users.update_own',
  USERS_DELETE: 'users.delete',

  // Role permissions
  ROLES_VIEW: 'roles.view',
  ROLES_CREATE: 'roles.create',
  ROLES_UPDATE: 'roles.update',
  ROLES_DELETE: 'roles.delete',
  ROLES_ASSIGN: 'roles.assign',

  // Permission permissions
  PERMISSIONS_VIEW: 'permissions.view',
  PERMISSIONS_CREATE: 'permissions.create',
  PERMISSIONS_DELETE: 'permissions.delete',
  PERMISSIONS_ASSIGN: 'permissions.assign',

  // MFA permissions
  MFA_MANAGE: 'mfa.manage',
  MFA_MANAGE_OWN: 'mfa.manage_own',

  // Auth permissions
  LOGOUT_ALL: 'logout.all',

  // Activity Logger permissions
  ACTIVITY_VIEW: 'activity.view',
  ACTIVITY_VIEW_OWN: 'activity.view_own',
  ACTIVITY_EXPORT: 'activity.export',
  ACTIVITY_DELETE: 'activity.delete',
} as const;

// Type for permission values
export type Permission = (typeof Permissions)[keyof typeof Permissions];

// Array of all permissions (useful for validation)
export const ALL_PERMISSIONS: Permission[] = Object.values(Permissions);

// Grouped permissions for easier access
export const PermissionGroups = {
  USERS: [
    Permissions.USERS_VIEW,
    Permissions.USERS_VIEW_OWN,
    Permissions.USERS_CREATE,
    Permissions.USERS_UPDATE,
    Permissions.USERS_UPDATE_OWN,
    Permissions.USERS_DELETE,
  ],
  ROLES: [
    Permissions.ROLES_VIEW,
    Permissions.ROLES_CREATE,
    Permissions.ROLES_UPDATE,
    Permissions.ROLES_DELETE,
    Permissions.ROLES_ASSIGN,
  ],
  PERMISSIONS: [
    Permissions.PERMISSIONS_VIEW,
    Permissions.PERMISSIONS_CREATE,
    Permissions.PERMISSIONS_DELETE,
    Permissions.PERMISSIONS_ASSIGN,
  ],
  MFA: [Permissions.MFA_MANAGE, Permissions.MFA_MANAGE_OWN],
  AUTH: [Permissions.LOGOUT_ALL],
  ACTIVITY: [
    Permissions.ACTIVITY_VIEW,
    Permissions.ACTIVITY_VIEW_OWN,
    Permissions.ACTIVITY_EXPORT,
    Permissions.ACTIVITY_DELETE,
  ],
} as const;
