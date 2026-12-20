import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Protege rutas reservadas al rol admin (HU23/HU29). */
export const adminGuard: CanMatchFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isLoggedIn() && auth.user()?.role === 'admin') {
    return true;
  }
  return router.createUrlTree(['/dashboard']);
};
