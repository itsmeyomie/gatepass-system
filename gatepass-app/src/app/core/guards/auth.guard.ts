import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { Permission, rolesForPermission } from '../permissions';

/** Blocks access until auth is resolved, then requires a signed-in user. */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.waitUntilReady();

  if (auth.isAuthenticated()) {
    return true;
  }
  return router.createUrlTree(['/login'], {
    queryParams: { redirect: state.url },
  });
};

/** Redirect authenticated users away from the login/signup pages. */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.waitUntilReady();

  if (!auth.isAuthenticated()) {
    return true;
  }
  return router.createUrlTree([auth.isPlatformAdmin() ? '/platform' : '/dashboard']);
};

/**
 * Permission-based route guard.
 * Route data: `{ permission: 'visitors.list' }` or `{ roles: [UserRole.ITAdministrator] }`
 */
export const roleGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.waitUntilReady();

  const permission = route.data?.['permission'] as Permission | undefined;
  const explicitRoles = route.data?.['roles'] as import('../models').UserRole[] | undefined;

  const allowed = permission ? rolesForPermission(permission) : (explicitRoles ?? []);

  if (allowed.length === 0 || auth.hasRole(...allowed)) {
    return true;
  }
  return router.createUrlTree(['/forbidden']);
};
