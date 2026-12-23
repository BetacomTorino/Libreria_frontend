import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import {
  Observable,
  catchError,
  finalize,
  map,
  of,
  shareReplay,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import {
  ApiErrorResponse,
  LoginRequest,
  LoginResponse,
  ParsedAuthError,
  RegisterRequest,
  User,
} from '../../shared/models/auth';

const ACCESS_TOKEN_KEY = 'libreria_access_token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly _currentUser = signal<User | null>(null);
  private readonly _accessToken = signal<string | null>(null);
  private readonly _isLoadingUser = signal(false);

  readonly currentUser = this._currentUser.asReadonly();
  readonly accessToken = this._accessToken.asReadonly();
  readonly isLoadingUser = this._isLoadingUser.asReadonly();
  readonly isAuthenticated = computed(
    () => !!this._accessToken() && !!this._currentUser(),
  );
  readonly isAdmin = computed(() => this._currentUser()?.role === 'ADMIN');
  readonly isAuthor = computed(() => {
    const role = this._currentUser()?.role;
    return role === 'AUTHOR' || role === 'ADMIN';
  });

  private refreshInFlight$: Observable<LoginResponse> | null = null;

  constructor() {
    if (this.isBrowser) {
      const savedToken = this.readTokenFromStorage();
      if (savedToken) {
        this._accessToken.set(savedToken);
        // dopo il costruttore: l'interceptor ha bisogno di AuthService gia' creato
        queueMicrotask(() => this.restoreSession());
      }
    }
  }

  register(req: RegisterRequest): Observable<User> {
    return this.http.post<User>(`${API_BASE_URL}/auth/register`, req);
  }

  login(req: LoginRequest): Observable<User> {
    return this.http
      .post<LoginResponse>(`${API_BASE_URL}/auth/login`, req, {
        withCredentials: true,
      })
      .pipe(
        tap((res) => {
          this.setAccessToken(res.accessToken);
        }),
        switchMap(() => this.fetchMe()),
      );
  }

  refreshToken(): Observable<LoginResponse> {
    if (this.refreshInFlight$) {
      return this.refreshInFlight$;
    }

    this.refreshInFlight$ = this.http
      .post<LoginResponse>(
        `${API_BASE_URL}/auth/refresh`,
        {},
        { withCredentials: true },
      )
      .pipe(
        tap((res) => {
          this.setAccessToken(res.accessToken);
        }),
        finalize(() => {
          this.refreshInFlight$ = null;
        }),
        shareReplay(1),
      );

    return this.refreshInFlight$;
  }

  fetchMe(): Observable<User> {
    return this.http.get<User>(`${API_BASE_URL}/auth/me`).pipe(
      tap((user) => {
        this._currentUser.set(user);
      }),
    );
  }

  logout(): Observable<void> {
    return this.http
      .post<void>(
        `${API_BASE_URL}/auth/logout`,
        {},
        { withCredentials: true },
      )
      .pipe(
        map(() => undefined),
        catchError(() => of(undefined)),
        finalize(() => {
          this.clearSession();
        }),
      );
  }

  clearSession(): void {
    this._accessToken.set(null);
    this._currentUser.set(null);
    if (this.isBrowser) {
      try {
        localStorage.removeItem(ACCESS_TOKEN_KEY);
      } catch {
        // Ignora eventuali blocchi dello storage del browser
      }
    }
  }

  parseAuthError(err: unknown): ParsedAuthError {
    const fallbackMessage = 'Si è verificato un errore imprevisto. Riprova.';
    const fieldErrors: Record<string, string> = {};

    if (!(err instanceof HttpErrorResponse)) {
      return { message: fallbackMessage, fieldErrors };
    }

    if (err.status === 0) {
      return {
        message:
          'Impossibile contattare il server. Verifica che il backend sia attivo sulla porta 9090.',
        fieldErrors,
      };
    }

    const rawError = err.error;

    if (typeof rawError === 'string') {
      return this.mapBackendCode(rawError, fieldErrors, fallbackMessage);
    }

    if (
      typeof rawError === 'object' &&
      rawError !== null &&
      'text' in rawError &&
      typeof (rawError as { text?: unknown }).text === 'string'
    ) {
      return this.mapBackendCode(
        (rawError as { text: string }).text,
        fieldErrors,
        fallbackMessage,
      );
    }

    if (typeof rawError === 'object' && rawError !== null) {
      const apiErr = rawError as Partial<ApiErrorResponse>;
      if (Array.isArray(apiErr.fieldErrors)) {
        for (const fe of apiErr.fieldErrors) {
          if (fe.field && fe.msg) {
            fieldErrors[fe.field] = fe.msg;
          }
        }
      }

      if (apiErr.code) {
        const mapped = this.mapBackendCode(
          apiErr.code,
          fieldErrors,
          apiErr.msg || fallbackMessage,
        );
        return {
          message: apiErr.msg || mapped.message,
          fieldErrors: mapped.fieldErrors,
        };
      }

      if (apiErr.msg) {
        return { message: apiErr.msg, fieldErrors };
      }
    }

    return { message: fallbackMessage, fieldErrors };
  }

  private mapBackendCode(
    rawCode: string,
    fieldErrors: Record<string, string>,
    fallbackMessage: string,
  ): ParsedAuthError {
    const code = rawCode.trim();
    switch (code) {
      case 'login-invalid':
      case 'login_invalid':
        return { message: 'Username o password non corretti.', fieldErrors };
      case 'user-not-active':
      case 'user_not_active':
        return { message: 'Questo account non è attivo.', fieldErrors };
      case 'user-username-exists':
      case 'user_username_exists':
        fieldErrors['username'] = 'Questo username è già in uso.';
        return { message: 'Questo username è già in uso.', fieldErrors };
      case 'user-email-exists':
      case 'user_email_exists':
        fieldErrors['email'] = 'Questa email è già registrata.';
        return { message: 'Questa email è già registrata.', fieldErrors };
      case 'user-not-found':
      case 'user_not_found':
        return { message: 'Utente non trovato.', fieldErrors };
      case 'refresh-token-missing':
      case 'refresh-token-invalid':
        return {
          message: "Sessione scaduta. Effettua nuovamente l'accesso.",
          fieldErrors,
        };
      default:
        return { message: code || fallbackMessage, fieldErrors };
    }
  }

  private restoreSession(): void {
    this._isLoadingUser.set(true);
    this.fetchMe()
      .pipe(
        catchError((err: unknown) => {
          if (err instanceof HttpErrorResponse && err.status === 401) {
            return this.refreshToken().pipe(switchMap(() => this.fetchMe()));
          }
          return throwError(() => err);
        }),
        catchError(() => {
          this.clearSession();
          return of(null);
        }),
        finalize(() => {
          this._isLoadingUser.set(false);
        }),
      )
      .subscribe();
  }

  private setAccessToken(token: string): void {
    this._accessToken.set(token);
    if (this.isBrowser) {
      try {
        localStorage.setItem(ACCESS_TOKEN_KEY, token);
      } catch {
        // Ignora eventuali blocchi dello storage del browser
      }
    }
  }

  private readTokenFromStorage(): string | null {
    try {
      return localStorage.getItem(ACCESS_TOKEN_KEY);
    } catch {
      return null;
    }
  }
}