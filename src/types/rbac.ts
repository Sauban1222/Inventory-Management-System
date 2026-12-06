export type UserRole = 'super_admin' | 'manager' | 'staff';

export type Permission =
  | 'dashboard:view'
  | 'analytics:financial'
  | 'products:view'
  | 'products:manage'
  | 'categories:view'
  | 'categories:manage'
  | 'inventory:view'
  | 'inventory:adjust'
  | 'suppliers:view'
  | 'suppliers:manage'
  | 'purchases:view'
  | 'purchases:manage'
  | 'sales:view'
  | 'sales:create'
  | 'sales:manage'
  | 'customers:view'
  | 'customers:manage'
  | 'invoices:view'
  | 'invoices:manage'
  | 'employees:view'
  | 'employees:manage'
  | 'reports:view'
  | 'reports:export'
  | 'notifications:view'
  | 'settings:profile'
  | 'settings:business'
  | 'audit:view';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  manager: 'Manager',
  staff: 'Staff',
};

export const PERMISSION_MATRIX: Record<UserRole, ReadonlySet<Permission>> = {
  super_admin: new Set<Permission>([
    'dashboard:view',
    'analytics:financial',
    'products:view',
    'products:manage',
    'categories:view',
    'categories:manage',
    'inventory:view',
    'inventory:adjust',
    'suppliers:view',
    'suppliers:manage',
    'purchases:view',
    'purchases:manage',
    'sales:view',
    'sales:create',
    'sales:manage',
    'customers:view',
    'customers:manage',
    'invoices:view',
    'invoices:manage',
    'employees:view',
    'employees:manage',
    'reports:view',
    'reports:export',
    'notifications:view',
    'settings:profile',
    'settings:business',
    'audit:view',
  ]),
  manager: new Set<Permission>([
    'dashboard:view',
    'analytics:financial',
    'products:view',
    'products:manage',
    'categories:view',
    'categories:manage',
    'inventory:view',
    'inventory:adjust',
    'suppliers:view',
    'suppliers:manage',
    'purchases:view',
    'purchases:manage',
    'sales:view',
    'sales:create',
    'sales:manage',
    'customers:view',
    'customers:manage',
    'invoices:view',
    'invoices:manage',
    'reports:view',
    'reports:export',
    'notifications:view',
    'settings:profile',
  ]),
  staff: new Set<Permission>([
    'dashboard:view',
    'products:view',
    'categories:view',
    'inventory:view',
    'sales:view',
    'sales:create',
    'customers:view',
    'invoices:view',
    'notifications:view',
    'settings:profile',
  ]),
};

export function roleHasPermission(role: UserRole, permission: Permission): boolean {
  return PERMISSION_MATRIX[role]?.has(permission) ?? false;
}
