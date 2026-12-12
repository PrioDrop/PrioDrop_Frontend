import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { PrioStore } from './prio-store';
import { homeFor, type Role } from './priodrop';

/** Only lets a signed-in user with the route's `data.role` through; others go to login or their own home. */
export const roleGuard: CanActivateFn = (route) => {
  const user = inject(PrioStore).user();
  const router = inject(Router);
  if (!user) return router.parseUrl('/');
  const role = route.data['role'] as Role;
  return user.role === role ? true : router.parseUrl(homeFor(user.role));
};
