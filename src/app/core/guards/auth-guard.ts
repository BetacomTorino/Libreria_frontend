import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { UserRole } from '../../shared/models/auth';
import { AuthService } from '../services/auth-service';

export const authGuard: CanActivateFn = (_route, state) => {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.accessToken()) {
    return true;
  }

  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: state.url },
  });
};

export const guestGuard: CanActivateFn = () => {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.accessToken()) {
    return router.createUrlTree(['/']);
  }

  return true;
};

export function roleGuard(...allowedRoles: UserRole[]): CanActivateFn {
  return (_route, state) => {
    const platformId = inject(PLATFORM_ID);
    if (!isPlatformBrowser(platformId)) {
      return true;
    }

    const authService = inject(AuthService);
    const router = inject(Router);

    if (!authService.accessToken()) {
      return router.createUrlTree(['/login'], {
        queryParams: { returnUrl: state.url },
      });
    }

    const user = authService.currentUser();
    if (user) {
      return allowedRoles.includes(user.role)
        ? true
        : router.createUrlTree(['/']);
    }

    return authService.fetchMe().pipe(
      map((loadedUser) =>
        allowedRoles.includes(loadedUser.role)
          ? true
          : router.createUrlTree(['/']),
      ),
      catchError(() =>
        of(
          router.createUrlTree(['/login'], {
            queryParams: { returnUrl: state.url },
          }),
        ),
      ),
    );
  };
}