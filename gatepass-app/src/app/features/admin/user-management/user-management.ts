import { Component, computed, inject, signal } from '@angular/core';

import { DatePipe } from '@angular/common';

import { FormsModule } from '@angular/forms';

import { UserService } from '../../../core/services/user.service';

import { DepartmentService } from '../../../core/services/department.service';

import { ToastService } from '../../../core/services/toast.service';

import { AppUser, UserRole } from '../../../core/models';

import { StatusBadge } from '../../../shared/status-badge/status-badge';



type EditDraft = AppUser & { newPassword?: string };



@Component({

  selector: 'app-user-management',

  imports: [FormsModule, StatusBadge, DatePipe],

  templateUrl: './user-management.html',

  styleUrl: './user-management.scss',

})

export class UserManagement {

  readonly usersApi = inject(UserService);

  private readonly deptApi = inject(DepartmentService);

  private readonly toast = inject(ToastService);



  readonly roles = Object.values(UserRole);

  readonly departmentNames = this.deptApi.activeDepartmentNames;

  readonly search = signal('');

  readonly showForm = signal(false);

  readonly editDraft = signal<EditDraft | null>(null);

  readonly saving = signal(false);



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

    this.editDraft.set(null);

    this.newUser = this.blank();

  }



  startEdit(user: AppUser): void {

    this.editDraft.set({

      ...user,

      department: user.department ?? '',

      phone: user.phone ?? '',

      newPassword: '',

    });

    this.showForm.set(false);

    queueMicrotask(() => {

      document.getElementById('edit-user-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    });

  }



  cancelEdit(): void {

    this.editDraft.set(null);

  }



  async saveEdit(): Promise<void> {

    const user = this.editDraft();

    if (!user?.fullName?.trim() || !user.email?.trim()) {

      this.toast.warning('Name and email are required.');

      return;

    }

    if (this.isDepartmentOfficer(user.role) && !user.department?.trim()) {

      this.toast.warning('Department is required for Department Officers.');

      return;

    }

    this.saving.set(true);

    try {

      const { newPassword, uid, createdAt, lastLogin, ...rest } = user;

      await this.usersApi.update(uid, {

        fullName: rest.fullName,

        email: rest.email,

        role: rest.role,

        phone: rest.phone,

        department: rest.department,

        active: rest.active,

      });

      if (newPassword?.trim()) {

        await this.usersApi.setPassword(uid, newPassword.trim());

        this.toast.info('Password reset email sent to the user.');

      }

      this.editDraft.set(null);

      this.toast.success('User updated.');

    } catch (e) {

      this.toast.error(this.formatError(e, 'Could not update user.'));

    } finally {

      this.saving.set(false);

    }

  }



  async addUser(): Promise<void> {

    if (!this.newUser.fullName || !this.newUser.email || !this.newUser.role) {

      this.toast.warning('Name, email and role are required.');

      return;

    }

    if (!this.newUser.password || this.newUser.password.length < 6) {

      this.toast.warning('Password must be at least 6 characters.');

      return;

    }

    if (this.isDepartmentOfficer(this.newUser.role) && !this.newUser.department) {

      this.toast.warning('Department is required for Department Officers.');

      return;

    }

    this.saving.set(true);

    try {

      const user = await this.usersApi.create(this.newUser);

      this.newUser = this.blank();

      this.showForm.set(false);

      this.toast.success(

        `Invitation created for ${user.fullName}. Share email ${user.email} and the password you set — they must tap Activate Account on first login.`,

      );

    } catch (e) {

      this.toast.error(this.formatError(e, 'Could not create user.'));

    } finally {

      this.saving.set(false);

    }

  }



  async toggleActive(user: AppUser): Promise<void> {

    try {

      await this.usersApi.toggleActive(user.uid);

      this.toast.info(`${user.fullName} ${user.active ? 'deactivated' : 'activated'}.`);

    } catch (e) {

      this.toast.error(this.formatError(e, 'Could not change user status.'));

    }

  }



  async deleteUser(user: AppUser): Promise<void> {

    if (!confirm(`Delete account for ${user.fullName}? This removes their profile from the system.`)) return;

    try {

      await this.usersApi.delete(user.uid);

      if (this.editDraft()?.uid === user.uid) {

        this.editDraft.set(null);

      }

      this.toast.success('User deleted.');

    } catch (e) {

      this.toast.error(this.formatError(e, 'Could not delete user.'));

    }

  }



  private formatError(e: unknown, fallback: string): string {

    if (e && typeof e === 'object' && 'code' in e) {

      const code = String((e as { code: string }).code);

      if (code === 'permission-denied') {

        return 'Permission denied. Sign in as IT Administrator with a valid users profile in Firestore.';

      }

    }

    return e instanceof Error ? e.message : fallback;

  }



  private blank(): Omit<AppUser, 'uid' | 'orgId' | 'createdAt' | 'active'> & { password: string } {

    return {

      fullName: '',

      email: '',

      role: UserRole.DepartmentOfficer,

      phone: '',

      department: '',

      password: '',

    };

  }

}


