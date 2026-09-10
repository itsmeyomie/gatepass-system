import { UserRole } from './models';

/**
 * Application permission keys — single source of truth for RBAC.
 * Maps to the BRD role matrix (Security Officer through Management).
 */
export type Permission =
  | 'dashboard'
  | 'visitors.list'
  | 'visitors.register'
  | 'visitors.checkout'
  | 'approvals'
  | 'vehicles.list'
  | 'vehicles.register'
  | 'vehicles.exit'
  | 'plateRecognition'
  | 'plateCaptures'
  | 'gatePasses'
  | 'employees'
  | 'reports'
  | 'users.manage'
  | 'departments.manage'
  | 'system.config'
  | 'resources'
  | 'billing';

/** Roles allowed per permission (BRD §8 + requested matrix). */
export const PERMISSIONS: Record<Permission, UserRole[]> = {
  dashboard: [
    UserRole.SecurityOfficer,
    UserRole.DepartmentOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
    UserRole.Management,
  ],
  'visitors.list': [
    UserRole.SecurityOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
  ],
  'visitors.register': [
    UserRole.SecurityOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
  ],
  'visitors.checkout': [
    UserRole.SecurityOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
  ],
  approvals: [
    UserRole.DepartmentOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
    UserRole.Management,
  ],
  'vehicles.list': [
    UserRole.SecurityOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
  ],
  'vehicles.register': [
    UserRole.SecurityOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
  ],
  'vehicles.exit': [
    UserRole.SecurityOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
  ],
  plateRecognition: [
    UserRole.SecurityOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
  ],
  plateCaptures: [
    UserRole.SecurityOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
  ],
  gatePasses: [
    UserRole.SecurityOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
  ],
  employees: [UserRole.SecuritySupervisor, UserRole.ITAdministrator],
  reports: [
    UserRole.DepartmentOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
    UserRole.Management,
  ],
  'users.manage': [UserRole.ITAdministrator],
  'departments.manage': [UserRole.ITAdministrator],
  'system.config': [UserRole.ITAdministrator],
  billing: [UserRole.ITAdministrator],
  resources: [
    UserRole.SecurityOfficer,
    UserRole.DepartmentOfficer,
    UserRole.SecuritySupervisor,
    UserRole.ITAdministrator,
    UserRole.Management,
  ],
};

export function canAccess(role: UserRole | null, permission: Permission): boolean {
  if (!role) return false;
  return PERMISSIONS[permission].includes(role);
}

export function rolesForPermission(permission: Permission): UserRole[] {
  return PERMISSIONS[permission];
}
