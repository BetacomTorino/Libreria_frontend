import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { AuthService } from '../services/auth-service';

const PUBLIC_AUTH_URLS = [
  `${API_BASE_URL}/auth/login`,
  `${API_BASE_URL}/auth/register`,
  `${API_BASE_URL}/auth/refresh`,
  `${API_BASE_URL}/auth/logout`,
];

function isPublicAuthRequest(url: string): boolean {
  return PUBLIC_AUTH_URLS.some(
    (publicUrl) => url === publicUrl || url.startsWith(`${publicUrl}?`),
  );
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_BASE_URL) || isPublicAuthRequest(req.url)) {
    return next(req);
  }

  const authService = inject(AuthService);
  const token = authService.accessToken();

  const authReq = token
    ? req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      })
    : req;

  return next(authReq).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && token) {
        return authService.refreshToken().pipe(
          switchMap((res) => {
            const retryReq = req.clone({
              setHeaders: {
                Authorization: `Bearer ${res.accessToken}`,
              },
            });
            return next(retryReq);
          }),
          catchError((refreshErr: unknown) => {
            authService.clearSession();
            return throwError(() => refreshErr);
          }),
        );
      }

      return throwError(() => err);
    }),
  );
};