import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EmployeeService } from '../../../core/services/employee.service';
import { DepartmentService } from '../../../core/services/department.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { Employee } from '../../../core/models';

@Component({
  selector: 'app-employee-list',
  imports: [FormsModule],
  templateUrl: './employee-list.html',
  styleUrl: './employee-list.scss',
})
export class EmployeeList {
  private readonly employeesApi = inject(EmployeeService);
  private readonly deptApi = inject(DepartmentService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly search = signal('');
  readonly showForm = signal(false);
  readonly editing = signal<Employee | null>(null);
  readonly departmentNames = this.deptApi.activeDepartmentNames;

  readonly canManage = computed(() => this.auth.can('employees'));

  newEmployee = this.blank();

  readonly employees = computed(() => {
    const q = this.search().toLowerCase().trim();
    return this.employeesApi.employees().filter(
      (e) =>
        !q ||
        e.name.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q),
    );
  });

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  toggleForm(): void {
    this.showForm.update((v) => !v);
    this.editing.set(null);
    this.newEmployee = this.blank();
  }

  add(): void {
    if (!this.newEmployee.name || !this.newEmployee.department || !this.newEmployee.email) return;
    const employee = this.employeesApi.create(this.newEmployee);
    this.newEmployee = this.blank();
    this.showForm.set(false);
    this.toast.success(`Employee ${employee.name} added.`);
  }

  startEdit(employee: Employee): void {
    this.editing.set({ ...employee });
    this.showForm.set(false);
  }

  saveEdit(): void {
    const e = this.editing();
    if (!e) return;
    this.employeesApi.update(e.id, e);
    this.editing.set(null);
    this.toast.success('Employee updated.');
  }

  deleteEmployee(employee: Employee): void {
    if (!confirm(`Delete ${employee.name} from directory?`)) return;
    this.employeesApi.delete(employee.id);
    this.toast.success('Employee deleted.');
  }

  private blank(): Omit<Employee, 'id'> {
    return { name: '', department: '', extension: '', mobile: '', email: '', approvalAuthority: false, title: '' };
  }
}
