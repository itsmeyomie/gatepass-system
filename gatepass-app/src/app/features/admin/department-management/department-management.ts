import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DepartmentService } from '../../../core/services/department.service';
import { ToastService } from '../../../core/services/toast.service';
import { Department } from '../../../core/models';
import { StatusBadge } from '../../../shared/status-badge/status-badge';

@Component({
  selector: 'app-department-management',
  imports: [FormsModule, StatusBadge, DatePipe],
  templateUrl: './department-management.html',
  styleUrl: './department-management.scss',
})
export class DepartmentManagement {
  private readonly deptApi = inject(DepartmentService);
  private readonly toast = inject(ToastService);

  readonly search = signal('');
  readonly showForm = signal(false);
  readonly editing = signal<Department | null>(null);

  newDept = this.blank();

  readonly departments = this.deptApi.departments;

  readonly filteredDepartments = computed(() => {
    const q = this.search().toLowerCase().trim();
    return this.departments().filter(
      (d) => !q || d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q),
    );
  });

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  toggleForm(): void {
    this.showForm.update((v) => !v);
    this.editing.set(null);
    this.newDept = this.blank();
  }

  openCreateForm(): void {
    this.editing.set(null);
    this.newDept = this.blank();
    this.showForm.set(true);
    queueMicrotask(() => {
      document.getElementById('dept-create-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  startEdit(dept: Department): void {
    this.editing.set({ ...dept });
    this.showForm.set(false);
  }

  cancelEdit(): void {
    this.editing.set(null);
  }

  saveEdit(): void {
    const dept = this.editing();
    if (!dept?.name?.trim() || !dept.code?.trim()) {
      this.toast.warning('Name and code are required.');
      return;
    }
    if (this.deptApi.nameTaken(dept.name, dept.id)) {
      this.toast.warning('A department with this name already exists.');
      return;
    }
    if (this.deptApi.codeTaken(dept.code, dept.id)) {
      this.toast.warning('This department code is already in use.');
      return;
    }
    if (!this.deptApi.update(dept.id, dept)) {
      this.toast.error('Could not update department.');
      return;
    }
    this.editing.set(null);
    this.toast.success('Department updated.');
  }

  addDept(): void {
    if (!this.newDept.name?.trim() || !this.newDept.code?.trim()) {
      this.toast.warning('Name and code are required.');
      return;
    }
    if (this.deptApi.nameTaken(this.newDept.name)) {
      this.toast.warning('A department with this name already exists.');
      return;
    }
    if (this.deptApi.codeTaken(this.newDept.code)) {
      this.toast.warning('This department code is already in use.');
      return;
    }
    const dept = this.deptApi.create(this.newDept);
    if (!dept) {
      this.toast.error('Could not create department.');
      return;
    }
    this.newDept = this.blank();
    this.showForm.set(false);
    this.toast.success(`Department ${dept.name} created.`);
  }

  toggleActive(dept: Department): void {
    if (dept.active) {
      this.deptApi.deactivate(dept.id);
      this.toast.info(`${dept.name} deactivated.`);
    } else {
      this.deptApi.activate(dept.id);
      this.toast.info(`${dept.name} activated.`);
    }
  }

  deleteDept(dept: Department): void {
    if (this.deptApi.isInUse(dept.name)) {
      this.toast.warning(
        `Cannot delete "${dept.name}" — it is linked to users, employees, or visitor records. Deactivate it instead.`,
      );
      return;
    }
    if (!confirm(`Permanently delete department "${dept.name}"? This cannot be undone.`)) return;
    if (!this.deptApi.delete(dept.id)) {
      this.toast.error('Could not delete department.');
      return;
    }
    this.toast.success('Department deleted.');
  }

  private blank(): Omit<Department, 'id' | 'createdAt' | 'active'> {
    return { name: '', code: '' };
  }
}
