import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** Guards the /platform/* route tree — SaaS-operator accounts only, not tenant users. */
export const platformGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.waitUntilReady();

  if (auth.isPlatformAdmin()) {
    return true;
  }
  return router.createUrlTree(['/forbidden']);
};
