import { DestroyRef, Injectable, inject } from '@angular/core';
import {
  Firestore,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from '@angular/fire/firestore';
import { Auth, sendPasswordResetEmail } from '@angular/fire/auth';
import { DataStoreService } from './data-store.service';
import { AppUser } from '../models';
import { environment } from '../../../environments/environment';
import { firestoreDate } from '../utils/firestore-mapper';
import { normalizeDepartment } from '../utils/department.util';

export interface CreateUserInput extends Omit<AppUser, 'uid' | 'createdAt' | 'active'> {
  password: string;
}

/**
 * User accounts — Firestore profiles + invite-based activation (works on Spark plan).
 */
@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly store = inject(DataStoreService);
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly auth = inject(Auth, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  readonly users = this.store.users;

  private readonly demoPasswords = new Map<string, string>();
  private unsubUsers: (() => void) | null = null;
  private unsubInvites: (() => void) | null = null;
  private activeUsers: AppUser[] = [];
  private pendingInvites: AppUser[] = [];

  constructor() {
    if (this.useFirestore()) {
      this.startFirestoreListeners();
      this.destroyRef.onDestroy(() => {
        this.unsubUsers?.();
        this.unsubInvites?.();
      });
    }
  }

  verifyDemoPassword(email: string, password: string): boolean {
    const user = this.store.users().find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) return false;
    const managed = this.demoPasswords.get(user.uid);
    if (managed) return managed === password;
    return password === 'demo123';
  }

  async create(data: CreateUserInput): Promise<AppUser> {
    if (!data.password || data.password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    if (this.useFirestore()) {
      if (!this.firestore) throw new Error('Firestore unavailable.');
      const email = data.email.trim().toLowerCase();
      const existingInvite = await getDoc(doc(this.firestore, 'userInvites', email));
      if (existingInvite.exists()) {
        throw new Error('An invitation already exists for this email.');
      }
      await setDoc(doc(this.firestore, 'userInvites', email), {
        fullName: data.fullName.trim(),
        email,
        role: data.role,
        department: normalizeDepartment(data.department) || null,
        phone: data.phone?.trim() || null,
        active: true,
        createdAt: serverTimestamp(),
      });
      return {
        ...data,
        email,
        uid: `invite:${email}`,
        active: true,
        createdAt: new Date(),
      };
    }

    const user: AppUser = {
      fullName: data.fullName.trim(),
      email: data.email.trim().toLowerCase(),
      role: data.role,
      department: data.department?.trim() || undefined,
      phone: data.phone?.trim() || undefined,
      uid: this.store.newId('u'),
      active: true,
      createdAt: new Date(),
    };
    this.demoPasswords.set(user.uid, data.password);
    this.store.users.update((list) => [...list, user]);
    return user;
  }

  async update(uid: string, patch: Partial<AppUser>): Promise<void> {
    const payload = this.toFirestorePatch(patch);
    if (Object.keys(payload).length === 0) return;

    if (uid.startsWith('invite:')) {
      const email = uid.replace('invite:', '');
      if (!this.firestore) throw new Error('Firestore unavailable.');

      const newEmail = typeof payload['email'] === 'string'
        ? (payload['email'] as string).trim().toLowerCase()
        : email;

      if (newEmail !== email) {
        const inviteRef = doc(this.firestore, 'userInvites', email);
        const snap = await getDoc(inviteRef);
        if (!snap.exists()) throw new Error('Invitation not found.');
        const merged = { ...snap.data(), ...payload, email: newEmail };
        await setDoc(doc(this.firestore, 'userInvites', newEmail), merged);
        await deleteDoc(inviteRef);
        return;
      }

      await updateDoc(doc(this.firestore, 'userInvites', email), payload);
      return;
    }

    if (this.useFirestore()) {
      if (!this.firestore) throw new Error('Firestore unavailable.');
      await updateDoc(doc(this.firestore, 'users', uid), payload);
      return;
    }

    this.store.users.update((list) =>
      list.map((u) => (u.uid === uid ? { ...u, ...patch, uid: u.uid } : u)),
    );
  }

  async setPassword(uid: string, password: string): Promise<void> {
    if (uid.startsWith('invite:')) {
      throw new Error('Pending invites use the password you set at creation — share it with the user.');
    }
    if (!password || password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    const user = this.store.users().find((u) => u.uid === uid);
    if (this.useFirestore() && user && this.auth) {
      await sendPasswordResetEmail(this.auth, user.email);
      return;
    }
    this.demoPasswords.set(uid, password);
  }

  async delete(uid: string): Promise<void> {
    const user = this.store.users().find((u) => u.uid === uid);
    const email = user?.email?.trim().toLowerCase();

    if (uid.startsWith('invite:')) {
      if (!this.firestore) throw new Error('Firestore unavailable.');
      await deleteDoc(doc(this.firestore, 'userInvites', uid.replace('invite:', '')));
      return;
    }

    if (this.useFirestore()) {
      if (!this.firestore) throw new Error('Firestore unavailable.');
      await deleteDoc(doc(this.firestore, 'users', uid));
      if (email) {
        const inviteRef = doc(this.firestore, 'userInvites', email);
        const inviteSnap = await getDoc(inviteRef);
        if (inviteSnap.exists()) {
          await deleteDoc(inviteRef);
        }
      }
      return;
    }

    this.demoPasswords.delete(uid);
    this.store.users.update((list) => list.filter((u) => u.uid !== uid));
  }

  async toggleActive(uid: string): Promise<void> {
    const user = this.store.users().find((u) => u.uid === uid);
    if (!user) throw new Error('User not found.');
    await this.update(uid, { active: !user.active });
  }

  isPendingInvite(uid: string): boolean {
    return uid.startsWith('invite:');
  }

  private toFirestorePatch(patch: Partial<AppUser>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    if (patch.fullName !== undefined) out['fullName'] = patch.fullName.trim();
    if (patch.email !== undefined) out['email'] = patch.email.trim().toLowerCase();
    if (patch.role !== undefined) out['role'] = patch.role;
    if (patch.phone !== undefined) out['phone'] = patch.phone.trim() || null;
    if (patch.department !== undefined) out['department'] = normalizeDepartment(patch.department) || null;
    if (patch.photoUrl !== undefined) out['photoUrl'] = patch.photoUrl || null;
    if (patch.active !== undefined) out['active'] = patch.active;
    return out;
  }

  private useFirestore(): boolean {
    return (
      !environment.useMockData &&
      !!this.firestore &&
      environment.firebase.apiKey !== 'YOUR_API_KEY'
    );
  }

  private startFirestoreListeners(): void {
    if (!this.firestore) return;

    const usersQ = query(collection(this.firestore, 'users'), orderBy('createdAt', 'desc'));
    this.unsubUsers = onSnapshot(
      usersQ,
      (snap) => {
        this.activeUsers = snap.docs.map((d) => this.mapUserDoc(d.id, d.data() as Record<string, unknown>));
        this.mergeUserLists();
      },
      (err) => console.error('users listener failed', err),
    );

    const invitesQ = query(collection(this.firestore, 'userInvites'), orderBy('createdAt', 'desc'));
    this.unsubInvites = onSnapshot(
      invitesQ,
      (snap) => {
        this.pendingInvites = snap.docs.map((d) => ({
          uid: `invite:${d.id}`,
          fullName: (d.data()['fullName'] as string) ?? '',
          email: (d.data()['email'] as string) ?? d.id,
          role: d.data()['role'] as AppUser['role'],
          department: (d.data()['department'] as string) || undefined,
          phone: (d.data()['phone'] as string) || undefined,
          active: d.data()['active'] !== false,
          createdAt: firestoreDate(d.data()['createdAt']),
        }));
        this.mergeUserLists();
      },
      (err) => console.error('userInvites listener failed', err),
    );
  }

  private mergeUserLists(): void {
    this.store.users.set([...this.pendingInvites, ...this.activeUsers]);
  }

  private mapUserDoc(id: string, data: Record<string, unknown>): AppUser {
    return {
      uid: id,
      fullName: (data['fullName'] as string) ?? '',
      email: (data['email'] as string) ?? '',
      role: data['role'] as AppUser['role'],
      department: (data['department'] as string) || undefined,
      phone: (data['phone'] as string) || undefined,
      photoUrl: (data['photoUrl'] as string) || undefined,
      active: data['active'] !== false,
      createdAt: firestoreDate(data['createdAt']),
      lastLogin: data['lastLogin'] ? firestoreDate(data['lastLogin']) : undefined,
    };
  }
}
