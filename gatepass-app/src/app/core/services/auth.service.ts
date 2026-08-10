import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Auth,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
} from '@angular/fire/auth';
import { Firestore, collection, deleteDoc, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc } from '@angular/fire/firestore';
import { AppUser, UserRole } from '../models';
import { Permission, canAccess } from '../permissions';
import { DataStoreService } from './data-store.service';
import { ToastService } from './toast.service';
import { UserService } from './user.service';
import { environment } from '../../../environments/environment';

const REMEMBER_KEY = 'dessra_remember_me';
const DEMO_SESSION_KEY = 'dessra_demo_session';

export interface LoginResult {
  ok: boolean;
  error?: string;
}

/**
 * Production-grade authentication with Firebase Auth + Firestore role profiles.
 *
 * When `environment.useMockData` is true (or Firebase is not configured), falls
 * back to demo auth against seeded users — fully demonstrable without credentials.
 *
 * Role is stored in Firestore `users/{uid}` (recommended for Angular because
 * profiles are easy to query/update from the client with security rules).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly auth = inject(Auth, { optional: true });
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly store = inject(DataStoreService);
  private readonly userService = inject(UserService);
  private readonly toast = inject(ToastService);

  /** Shared password for all demo accounts. */
  static readonly DEMO_PASSWORD = 'demo123';

  readonly currentUser = signal<AppUser | null>(null);
  readonly authReady = signal(false);
  readonly loading = signal(false);

  readonly isAuthenticated = computed(() => this.currentUser() !== null);
  readonly role = computed(() => this.currentUser()?.role ?? null);
  readonly isDemoMode = computed(() => this.useDemoAuth());

  /** Quick-pick accounts surfaced on the login screen. */
  readonly demoAccounts = computed(() => this.store.users());

  private readyPromise: Promise<void> | null = null;
  private readyResolve: (() => void) | null = null;

  constructor() {
    this.initAuthListener();
  }

  /** Block guards until Firebase / demo session has been resolved. */
  waitUntilReady(): Promise<void> {
    if (this.authReady()) return Promise.resolve();
    if (!this.readyPromise) {
      this.readyPromise = new Promise((resolve) => {
        this.readyResolve = resolve;
      });
    }
    return this.readyPromise;
  }

  /**
   * Sign in with email/password.
   * @param rememberMe When true, session persists across browser restarts.
   */
  async login(email: string, password: string, rememberMe = true): Promise<LoginResult> {
    this.loading.set(true);
    try {
      if (this.useDemoAuth()) {
        return this.demoLogin(email, password, rememberMe);
      }
      return await this.firebaseLogin(email, password, rememberMe);
    } finally {
      this.loading.set(false);
    }
  }

  /** First-time setup for accounts created by IT Admin (Spark plan — no Cloud Functions). */
  async activateAccount(email: string, password: string, rememberMe = true): Promise<LoginResult> {
    this.loading.set(true);
    try {
      if (this.useDemoAuth()) {
        return { ok: false, error: 'Account activation is only available with Firebase configured.' };
      }
      if (!this.auth || !this.firestore) {
        return { ok: false, error: 'Authentication service unavailable.' };
      }
      if (password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }

      const normalized = email.trim().toLowerCase();
      await setPersistence(
        this.auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence,
      );
      const credential = await createUserWithEmailAndPassword(this.auth, normalized, password);
      const profile = await this.resolveProfileAfterAuth(credential.user.uid, normalized);
      if (!profile) {
        await signOut(this.auth);
        return {
          ok: false,
          error: 'No invitation found for this email. Ask IT to create your account in User Management first.',
        };
      }
      this.currentUser.set({ ...profile, lastLogin: new Date() });
      localStorage.setItem(REMEMBER_KEY, rememberMe ? '1' : '0');
      this.toast.success(`Welcome, ${profile.fullName}!`);
      return { ok: true };
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/email-already-in-use') {
        return this.activateExistingAuthAccount(email, password, rememberMe);
      }
      const messages: Record<string, string> = {
        'auth/weak-password': 'Password must be at least 6 characters.',
        'auth/invalid-email': 'Enter a valid email address.',
      };
      return { ok: false, error: messages[code] ?? 'Unable to activate account.' };
    } finally {
      this.loading.set(false);
    }
  }

  async sendPasswordReset(email: string): Promise<LoginResult> {
    if (!this.auth) return { ok: false, error: 'Authentication unavailable.' };
    try {
      await sendPasswordResetEmail(this.auth, email.trim());
      this.toast.info('Password reset email sent.');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not send reset email.' };
    }
  }

  async logout(): Promise<void> {
    this.loading.set(true);
    try {
      if (this.useDemoAuth()) {
        sessionStorage.removeItem(DEMO_SESSION_KEY);
        localStorage.removeItem(DEMO_SESSION_KEY);
      } else if (this.auth) {
        await signOut(this.auth);
      }
      this.currentUser.set(null);
      this.toast.info('You have been signed out.');
    } finally {
      this.loading.set(false);
    }
  }

  hasRole(...roles: UserRole[]): boolean {
    const current = this.role();
    return current !== null && roles.includes(current);
  }

  can(permission: Permission): boolean {
    return canAccess(this.role(), permission);
  }

  private useDemoAuth(): boolean {
    return (
      environment.useMockData ||
      !this.auth ||
      environment.firebase.apiKey === 'YOUR_API_KEY'
    );
  }

  private initAuthListener(): void {
    if (this.useDemoAuth()) {
      const restored = this.restoreDemoSession();
      this.currentUser.set(restored);
      this.markReady();
      return;
    }

    if (!this.auth) {
      this.markReady();
      return;
    }

    onAuthStateChanged(this.auth, async (firebaseUser) => {
      if (firebaseUser) {
        const profile = await this.resolveProfileAfterAuth(
          firebaseUser.uid,
          firebaseUser.email,
        );
        this.currentUser.set(profile);
      } else {
        this.currentUser.set(null);
      }
      this.markReady();
    });
  }

  private markReady(): void {
    if (!this.authReady()) {
      this.authReady.set(true);
      this.readyResolve?.();
    }
  }

  private demoLogin(email: string, password: string, rememberMe: boolean): LoginResult {
    const normalized = email.trim().toLowerCase();
    const user = this.store.users().find((u) => u.email.toLowerCase() === normalized);

    if (!user) {
      return { ok: false, error: 'No account found for that email address.' };
    }
    if (password !== AuthService.DEMO_PASSWORD && !this.userService.verifyDemoPassword(normalized, password)) {
      return { ok: false, error: 'Incorrect password. Demo password is demo123.' };
    }
    if (!user.active) {
      return { ok: false, error: 'This account has been deactivated. Contact IT.' };
    }

    const signedIn: AppUser = { ...user, lastLogin: new Date() };
    this.currentUser.set(signedIn);
    this.persistDemoSession(signedIn, rememberMe);
    localStorage.setItem(REMEMBER_KEY, rememberMe ? '1' : '0');
    this.toast.success(`Welcome back, ${signedIn.fullName}!`);
    return { ok: true };
  }

  private async firebaseLogin(
    email: string,
    password: string,
    rememberMe: boolean,
  ): Promise<LoginResult> {
    if (!this.auth) {
      return { ok: false, error: 'Authentication service unavailable.' };
    }

    try {
      await setPersistence(
        this.auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence,
      );
      const credential = await signInWithEmailAndPassword(this.auth, email.trim(), password);
      const profile = await this.resolveProfileAfterAuth(
        credential.user.uid,
        credential.user.email,
      );

      if (!profile) {
        await signOut(this.auth);
        return {
          ok: false,
          error:
            'Your Firebase login exists but has no Dessra profile. If IT just added you, use Activate Account. Otherwise ask IT to add you in User Management.',
        };
      }
      if (!profile.active) {
        await signOut(this.auth);
        return { ok: false, error: 'This account has been deactivated.' };
      }

      this.currentUser.set({ ...profile, lastLogin: new Date() });
      localStorage.setItem(REMEMBER_KEY, rememberMe ? '1' : '0');
      this.toast.success(`Welcome back, ${profile.fullName}!`);
      return { ok: true };
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      const messages: Record<string, string> = {
        'auth/invalid-credential': 'Invalid email or password. First time? Use Activate Account.',
        'auth/user-not-found': 'No account found. If IT created your account, tap Activate Account first.',
        'auth/wrong-password': 'Incorrect password.',
        'auth/too-many-requests': 'Too many attempts. Please wait and try again.',
        'auth/user-disabled': 'This account has been disabled.',
      };
      return { ok: false, error: messages[code] ?? 'Unable to sign in. Please try again.' };
    }
  }

  private async activateExistingAuthAccount(
    email: string,
    password: string,
    rememberMe: boolean,
  ): Promise<LoginResult> {
    if (!this.auth) {
      return { ok: false, error: 'Authentication service unavailable.' };
    }
    try {
      const normalized = email.trim().toLowerCase();
      await setPersistence(
        this.auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence,
      );
      const credential = await signInWithEmailAndPassword(this.auth, normalized, password);
      const profile = await this.resolveProfileAfterAuth(credential.user.uid, normalized);
      if (!profile) {
        await signOut(this.auth);
        return {
          ok: false,
          error:
            'This email is already registered in Firebase but has no Dessra profile. Ask IT to recreate your invitation in User Management, then try Activate Account again.',
        };
      }
      this.currentUser.set({ ...profile, lastLogin: new Date() });
      localStorage.setItem(REMEMBER_KEY, rememberMe ? '1' : '0');
      this.toast.success(`Welcome, ${profile.fullName}!`);
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'This email is already registered. Check your password, or use Sign In.',
      };
    }
  }

  /**
   * Load profile from Firestore, or create it from a pending invite / first-admin bootstrap.
   */
  private async resolveProfileAfterAuth(uid: string, email: string | null): Promise<AppUser | null> {
    const existing = await this.loadFirestoreProfile(uid, email);
    if (existing) return existing;

    const normalized = email?.trim().toLowerCase() ?? '';
    if (normalized) {
      const fromInvite = await this.completeInviteProfile(uid, normalized);
      if (fromInvite) {
        this.toast.info('Account profile linked from your IT invitation.');
        return fromInvite;
      }
    }

    if (normalized && (await this.canBootstrapFirstAdmin(normalized))) {
      return this.bootstrapFirstAdmin(uid, normalized);
    }

    return null;
  }

  private async canBootstrapFirstAdmin(email: string): Promise<boolean> {
    if (!this.firestore) return false;

    const allowed = environment.bootstrapAdminEmails ?? [];
    if (allowed.length > 0 && !allowed.map((e) => e.toLowerCase()).includes(email)) {
      return false;
    }

    const snap = await getDocs(query(collection(this.firestore, 'users'), limit(1)));
    return snap.empty;
  }

  private async bootstrapFirstAdmin(uid: string, email: string): Promise<AppUser> {
    if (!this.firestore) {
      throw new Error('Firestore unavailable.');
    }

    const localPart = email.split('@')[0] ?? 'Administrator';
    const profile: AppUser = {
      uid,
      fullName: localPart.replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      email,
      role: UserRole.ITAdministrator,
      active: true,
      createdAt: new Date(),
      lastLogin: new Date(),
    };

    await setDoc(doc(this.firestore, 'users', uid), {
      fullName: profile.fullName,
      email: profile.email,
      role: profile.role,
      department: null,
      phone: null,
      active: true,
      createdAt: serverTimestamp(),
    });

    this.toast.info('Initial IT Administrator profile created for this account.');
    return profile;
  }

  private async completeInviteProfile(uid: string, email: string): Promise<AppUser | null> {
    if (!this.firestore) return null;
    const inviteRef = doc(this.firestore, 'userInvites', email.toLowerCase());
    const inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists()) return null;

    const data = inviteSnap.data();
    const profile: AppUser = {
      uid,
      fullName: (data['fullName'] as string) ?? email,
      email: (data['email'] as string) ?? email,
      role: data['role'] as UserRole,
      department: (data['department'] as string) || undefined,
      phone: (data['phone'] as string) || undefined,
      active: data['active'] !== false,
      createdAt: new Date(),
      lastLogin: new Date(),
    };

    await setDoc(doc(this.firestore, 'users', uid), {
      fullName: profile.fullName,
      email: profile.email,
      role: profile.role,
      department: profile.department ?? null,
      phone: profile.phone ?? null,
      active: profile.active,
      createdAt: serverTimestamp(),
    });
    await deleteDoc(inviteRef);
    return profile;
  }

  private async loadFirestoreProfile(uid: string, email: string | null): Promise<AppUser | null> {
    if (!this.firestore) return null;

    try {
      const snap = await getDoc(doc(this.firestore, 'users', uid));
      if (!snap.exists()) {
        // Fallback: match seeded demo users by email during migration
        const fallback = this.store.users().find(
          (u) => u.email.toLowerCase() === (email ?? '').toLowerCase(),
        );
        if (fallback) return { ...fallback, uid };
        return null;
      }

      const data = snap.data();
      return {
        uid,
        fullName: (data['fullName'] as string) ?? email ?? 'User',
        email: (data['email'] as string) ?? email ?? '',
        role: data['role'] as UserRole,
        department: data['department'] as string | undefined,
        phone: data['phone'] as string | undefined,
        photoUrl: data['photoUrl'] as string | undefined,
        active: data['active'] !== false,
        createdAt: data['createdAt']?.toDate?.() ?? new Date(),
        lastLogin: new Date(),
      };
    } catch {
      return null;
    }
  }

  private persistDemoSession(user: AppUser, rememberMe: boolean): void {
    const storage = rememberMe ? localStorage : sessionStorage;
    storage.setItem(DEMO_SESSION_KEY, JSON.stringify(user));
    // Clear the other storage to avoid stale sessions
    (rememberMe ? sessionStorage : localStorage).removeItem(DEMO_SESSION_KEY);
  }

  private restoreDemoSession(): AppUser | null {
    try {
      const remember = localStorage.getItem(REMEMBER_KEY) !== '0';
      const raw = remember
        ? localStorage.getItem(DEMO_SESSION_KEY)
        : sessionStorage.getItem(DEMO_SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as AppUser;
    } catch {
      return null;
    }
  }
}
