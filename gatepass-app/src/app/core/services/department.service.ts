import { Injectable, computed, inject } from '@angular/core';
import { DataStoreService } from './data-store.service';
import { Department } from '../models';

@Injectable({ providedIn: 'root' })
export class DepartmentService {
  private readonly store = inject(DataStoreService);

  readonly departments = this.store.departments;

  /** Active departments sorted by name — for dropdowns. */
  readonly activeDepartments = computed(() =>
    this.departments()
      .filter((d) => d.active)
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  readonly activeDepartmentNames = computed(() =>
    this.activeDepartments().map((d) => d.name),
  );

  getById(id: string): Department | undefined {
    return this.departments().find((d) => d.id === id);
  }

  /** True if users, employees, visitors, or approvals reference this department name. */
  isInUse(name: string): boolean {
    const n = name.trim();
    return (
      this.store.users().some((u) => u.department === n) ||
      this.store.employees().some((e) => e.department === n) ||
      this.store.visitors().some((v) => v.department === n) ||
      this.store.approvals().some((a) => a.department === n)
    );
  }

  codeTaken(code: string, excludeId?: string): boolean {
    const c = code.trim().toUpperCase();
    return this.departments().some(
      (d) => d.id !== excludeId && d.code.trim().toUpperCase() === c,
    );
  }

  nameTaken(name: string, excludeId?: string): boolean {
    const n = name.trim().toLowerCase();
    return this.departments().some(
      (d) => d.id !== excludeId && d.name.trim().toLowerCase() === n,
    );
  }

  create(data: Omit<Department, 'id' | 'createdAt' | 'active'>): Department | null {
    const name = data.name.trim();
    const code = data.code.trim().toUpperCase();
    if (!name || !code) return null;
    if (this.nameTaken(name) || this.codeTaken(code)) return null;

    const dept: Department = {
      name,
      code,
      id: this.store.newId('dept'),
      active: true,
      createdAt: new Date(),
    };
    this.store.departments.update((list) => [...list, dept]);
    return dept;
  }

  update(id: string, patch: Partial<Department>): boolean {
    const current = this.getById(id);
    if (!current) return false;

    const name = (patch.name ?? current.name).trim();
    const code = (patch.code ?? current.code).trim().toUpperCase();
    if (!name || !code) return false;
    if (this.nameTaken(name, id) || this.codeTaken(code, id)) return false;

    if (patch.name && patch.name !== current.name && this.isInUse(current.name)) {
      this.renameReferences(current.name, name);
    }

    this.store.departments.update((list) =>
      list.map((d) =>
        d.id === id ? { ...d, ...patch, name, code, id: d.id } : d,
      ),
    );
    return true;
  }

  private renameReferences(from: string, to: string): void {
    this.store.users.update((list) =>
      list.map((u) => (u.department === from ? { ...u, department: to } : u)),
    );
    this.store.employees.update((list) =>
      list.map((e) => (e.department === from ? { ...e, department: to } : e)),
    );
    this.store.visitors.update((list) =>
      list.map((v) => (v.department === from ? { ...v, department: to } : v)),
    );
    this.store.approvals.update((list) =>
      list.map((a) => (a.department === from ? { ...a, department: to } : a)),
    );
  }

  deactivate(id: string): void {
    this.update(id, { active: false });
  }

  activate(id: string): void {
    this.update(id, { active: true });
  }

  delete(id: string): boolean {
    const dept = this.getById(id);
    if (!dept) return false;
    if (this.isInUse(dept.name)) return false;
    this.store.departments.update((list) => list.filter((d) => d.id !== id));
    return true;
  }
}
