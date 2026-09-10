import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { OrgContextService } from '../services/org-context.service';
import { isAccessAllowed } from '../utils/subscription-state.util';
import { environment } from '../../../environments/environment';

const EXEMPT_PREFIXES = ['/billing'];

/**
 * Blocks access to the app once a tenant's trial/paid period + grace window has
 * lapsed, redirecting to /billing — except /billing itself, so a locked-out IT
 * Administrator can still reach the page that lets them pay.
 *
 * Registered as canActivateChild on the MainLayout parent route, so it runs for
 * every child route at once. Demo/mock mode has no billing enforcement.
 */
export const subscriptionGuard: CanActivateChildFn = async (_route, state) => {
  const auth = inject(AuthService);
  const orgContext = inject(OrgContextService);
  const router = inject(Router);

  if (environment.useMockData || auth.isPlatformAdmin()) {
    return true;
  }
  if (EXEMPT_PREFIXES.some((p) => state.url.startsWith(p))) {
    return true;
  }

  const sub = orgContext.subscription();
  // Not loaded yet (brief window right after login) — don't bounce, rules still
  // gate the actual data. Firestore access itself is the real security boundary.
  if (sub === null) return true;

  if (isAccessAllowed(sub)) return true;
  return router.createUrlTree(['/billing']);
};
