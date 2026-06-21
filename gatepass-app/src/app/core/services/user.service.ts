import { Injectable, inject } from '@angular/core';
import { DataStoreService } from './data-store.service';
import { AppUser } from '../models';

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly store = inject(DataStoreService);

  readonly users = this.store.users;

  create(data: Omit<AppUser, 'uid' | 'createdAt' | 'active'>): AppUser {
    const user: AppUser = {
      ...data,
      uid: this.store.newId('u'),
      active: true,
      createdAt: new Date(),
    };
    this.store.users.update((list) => [...list, user]);
    return user;
  }

  update(uid: string, patch: Partial<AppUser>): void {
    this.store.users.update((list) =>
      list.map((u) => (u.uid === uid ? { ...u, ...patch, uid: u.uid } : u)),
    );
  }

  delete(uid: string): void {
    this.store.users.update((list) => list.filter((u) => u.uid !== uid));
  }

  toggleActive(uid: string): void {
    this.store.users.update((list) =>
      list.map((u) => (u.uid === uid ? { ...u, active: !u.active } : u)),
    );
  }
}
