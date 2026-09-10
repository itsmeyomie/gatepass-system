import { DestroyRef, Injectable, effect, inject } from '@angular/core';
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
  where,
} from '@angular/fire/firestore';
import { Auth, sendPasswordResetEmail } from '@angular/fire/auth';
import { DataStoreService } from './data-store.service';
import { OrgContextService } from './org-context.service';
import { AppUser } from '../models';
import { environment } from '../../../environments/environment';
import { firestoreDate } from '../utils/firestore-mapper';
import { normalizeDepartment } from '../utils/department.util';

export interface CreateUserInput extends Omit<AppUser, 'uid' | 'orgId' | 'createdAt' | 'active'> {
  password: string;
}

/**
 * User accounts — Firestore profiles + invite-based activation (works on Spark plan).
 *
 * `users`/`userInvites` stay top-level collections (a login must resolve a profile
 * by uid alone, before the client knows which org subtree to read) but every doc
 * carries `orgId` and every query here is scoped to the signed-in user's org.
 *
 * Injects OrgContextService rather than AuthService — AuthService already imports
 * UserService, so the reverse injection would be an Angular DI cycle.
 */
@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly store = inject(DataStoreService);
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly auth = inject(Auth, { optional: true });
  private readonly orgContext = inject(OrgContextService);
  private readonly destroyRef = inject(DestroyRef);

  readonly users = this.store.users;

  private readonly demoPasswords = new Map<string, string>();
  private unsubUsers: (() => void) | null = null;
  private unsubInvites: (() => void) | null = null;
  private activeUsers: AppUser[] = [];
  private pendingInvites: AppUser[] = [];

  constructor() {
    effect(() => {
      const orgId = this.orgContext.orgId();
      this.stopFirestoreListeners();
      if (this.useFirestore() && orgId) {
        this.startFirestoreListeners(orgId);
      }
    });
    this.destroyRef.onDestroy(() => this.stopFirestoreListeners());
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
      const orgId = this.requireOrgId();
      const email = data.email.trim().toLowerCase();
      const existingInvite = await getDoc(doc(this.firestore, 'userInvites', email));
      if (existingInvite.exists()) {
        throw new Error('An invitation already exists for this email.');
      }
      await setDoc(doc(this.firestore, 'userInvites', email), {
        orgId,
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
        orgId,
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
      orgId: this.orgContext.orgId() ?? 'demo-org',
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

  private requireOrgId(): string {
    const orgId = this.orgContext.orgId();
    if (!orgId) throw new Error('No organization context — sign in again.');
    return orgId;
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

  private startFirestoreListeners(orgId: string): void {
    if (!this.firestore) return;

    const usersQ = query(
      collection(this.firestore, 'users'),
      where('orgId', '==', orgId),
      orderBy('createdAt', 'desc'),
    );
    this.unsubUsers = onSnapshot(
      usersQ,
      (snap) => {
        this.activeUsers = snap.docs.map((d) => this.mapUserDoc(d.id, d.data() as Record<string, unknown>));
        this.mergeUserLists();
      },
      (err) => console.error('users listener failed', err),
    );

    const invitesQ = query(
      collection(this.firestore, 'userInvites'),
      where('orgId', '==', orgId),
      orderBy('createdAt', 'desc'),
    );
    this.unsubInvites = onSnapshot(
      invitesQ,
      (snap) => {
        this.pendingInvites = snap.docs.map((d) => ({
          uid: `invite:${d.id}`,
          orgId: (d.data()['orgId'] as string) ?? orgId,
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

  private stopFirestoreListeners(): void {
    this.unsubUsers?.();
    this.unsubInvites?.();
    this.unsubUsers = null;
    this.unsubInvites = null;
  }

  private mergeUserLists(): void {
    this.store.users.set([...this.pendingInvites, ...this.activeUsers]);
  }

  private mapUserDoc(id: string, data: Record<string, unknown>): AppUser {
    return {
      uid: id,
      orgId: (data['orgId'] as string) ?? '',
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
