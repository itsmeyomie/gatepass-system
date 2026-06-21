import { Injectable, inject } from '@angular/core';
import { DataStoreService } from './data-store.service';
import { Employee } from '../models';

@Injectable({ providedIn: 'root' })
export class EmployeeService {
  private readonly store = inject(DataStoreService);

  readonly employees = this.store.employees;

  create(data: Omit<Employee, 'id'>): Employee {
    const employee: Employee = { ...data, id: this.store.newId('e') };
    this.store.employees.update((list) => [...list, employee]);
    return employee;
  }

  update(id: string, patch: Partial<Employee>): void {
    this.store.employees.update((list) =>
      list.map((e) => (e.id === id ? { ...e, ...patch, id: e.id } : e)),
    );
  }

  delete(id: string): void {
    this.store.employees.update((list) => list.filter((e) => e.id !== id));
  }
}
