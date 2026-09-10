/**
 * System user roles (BRD §8 - System Users).
 * Each role maps to a distinct set of responsibilities and route permissions.
 */
export enum UserRole {
  SecurityOfficer = 'Security Officer',
  DepartmentOfficer = 'Department Officer',
  SecuritySupervisor = 'Security Supervisor',
  ITAdministrator = 'IT Administrator',
  Management = 'Management',
}

export interface AppUser {
  uid: string;
  /** Tenant this user belongs to — see core/models/organization.model.ts. */
  orgId: string;
  fullName: string;
  email: string;
  role: UserRole;
  /** Department association, relevant for Department Officers. */
  department?: string;
  phone?: string;
  photoUrl?: string;
  active: boolean;
  createdAt: Date;
  lastLogin?: Date;
}
