import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { UserService } from '../../../core/services/user.service';
import { DepartmentService } from '../../../core/services/department.service';
import { ToastService } from '../../../core/services/toast.service';
import { AppUser, UserRole } from '../../../core/models';
import { StatusBadge } from '../../../shared/status-badge/status-badge';

@Component({
  selector: 'app-user-management',
  imports: [FormsModule, StatusBadge, DatePipe],
  templateUrl: './user-management.html',
  styleUrl: './user-management.scss',
})
export class UserManagement {
  private readonly usersApi = inject(UserService);
  private readonly deptApi = inject(DepartmentService);
  private readonly toast = inject(ToastService);

  readonly roles = Object.values(UserRole);
  readonly departmentNames = this.deptApi.activeDepartmentNames;
  readonly search = signal('');
  readonly showForm = signal(false);
  readonly editing = signal<AppUser | null>(null);

  newUser = this.blank();
  readonly users = this.usersApi.users;

  readonly filteredUsers = computed(() => {
    const q = this.search().toLowerCase().trim();
    return this.users().filter(
      (u) =>
        !q ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q),
    );
  });

  isDepartmentOfficer(role: UserRole): boolean {
    return role === UserRole.DepartmentOfficer;
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  toggleForm(): void {
    this.showForm.update((v) => !v);
    this.editing.set(null);
    this.newUser = this.blank();
  }

  startEdit(user: AppUser): void {
    this.editing.set({ ...user });
    this.showForm.set(false);
  }

  cancelEdit(): void {
    this.editing.set(null);
  }

  saveEdit(): void {
    const user = this.editing();
    if (!user?.fullName || !user.email) {
      this.toast.warning('Name and email are required.');
      return;
    }
    if (this.isDepartmentOfficer(user.role) && !user.department) {
      this.toast.warning('Department is required for Department Officers.');
      return;
    }
    this.usersApi.update(user.uid, user);
    this.editing.set(null);
    this.toast.success('User updated.');
  }

  addUser(): void {
    if (!this.newUser.fullName || !this.newUser.email || !this.newUser.role) {
      this.toast.warning('Name, email and role are required.');
      return;
    }
    if (this.isDepartmentOfficer(this.newUser.role) && !this.newUser.department) {
      this.toast.warning('Department is required for Department Officers.');
      return;
    }
    const user = this.usersApi.create(this.newUser);
    this.newUser = this.blank();
    this.showForm.set(false);
    this.toast.success(`User ${user.fullName} created.`);
  }

  toggleActive(user: AppUser): void {
    this.usersApi.toggleActive(user.uid);
    this.toast.info(`${user.fullName} ${user.active ? 'deactivated' : 'activated'}.`);
  }

  deleteUser(user: AppUser): void {
    if (!confirm(`Delete account for ${user.fullName}?`)) return;
    this.usersApi.delete(user.uid);
    this.toast.success('User deleted.');
  }

  private blank(): Omit<AppUser, 'uid' | 'createdAt' | 'active'> {
    return {
      fullName: '',
      email: '',
      role: UserRole.SecurityOfficer,
      phone: '',
      department: '',
    };
  }
}
