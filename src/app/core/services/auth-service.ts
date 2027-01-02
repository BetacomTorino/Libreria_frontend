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

// Chiave usata in localStorage per salvare il token JWT di accesso tra un refresh e l'altro.
const ACCESS_TOKEN_KEY = 'libreria_access_token';

// Servizio singleton (disponibile in tutta l'app) che gestisce autenticazione, token e utente loggato.
@Injectable({ providedIn: 'root' })
export class AuthService {
  // inject() è la sintassi moderna di Angular per la Dependency Injection (alternativa al costruttore).
  private readonly http = inject(HttpClient);
  // PLATFORM_ID serve perché il progetto ha SSR: ci fa capire se il codice gira nel browser o su Node.js.
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  // Signal privati scrivibili: solo questo servizio può modificarli con .set(...).
  private readonly _currentUser = signal<User | null>(null);
  private readonly _accessToken = signal<string | null>(null);
  private readonly _isLoadingUser = signal(false);

  // Versioni pubbliche in sola lettura (asReadonly()): i componenti possono leggerle ma non sovrascriverle.
  readonly currentUser = this._currentUser.asReadonly();
  readonly accessToken = this._accessToken.asReadonly();
  readonly isLoadingUser = this._isLoadingUser.asReadonly();

  // computed(): signal derivati che si aggiornano da soli quando cambiano _accessToken o _currentUser.
  // "!!" converte un valore (stringa/oggetto o null) in booleano puro (true/false).
  readonly isAuthenticated = computed(
    () => !!this._accessToken() && !!this._currentUser(),
  );
  readonly isAdmin = computed(() => this._currentUser()?.role === 'ADMIN');
  readonly isAuthor = computed(() => {
    // Optional chaining (?.): se _currentUser() è null restituisce undefined senza lanciare errori.
    const role = this._currentUser()?.role;
    return role === 'AUTHOR' || role === 'ADMIN';
  });

  // Memorizza una chiamata di refresh in corso così più richieste 401 simultanee condividono lo stesso refresh.
  private refreshInFlight$: Observable<LoginResponse> | null = null;

  constructor() {
    // Accede a localStorage solo nel browser (sul server SSR non esiste).
    if (this.isBrowser) {
      const savedToken = this.readTokenFromStorage();
      if (savedToken) {
        this._accessToken.set(savedToken);
        // dopo il costruttore: l'interceptor ha bisogno di AuthService gia' creato
        queueMicrotask(() => this.restoreSession());
      }
      // l'evento "storage" arriva solo alle altre schede, non a quella che ha scritto il token
      window.addEventListener('storage', (event) => {
        if (event.key === ACCESS_TOKEN_KEY) this.syncWithOtherTabs(event.newValue);
      });
    }
  }

  // POST /api/auth/register -> registra un nuovo utente e restituisce l'oggetto User creato.
  register(req: RegisterRequest): Observable<User> {
    return this.http.post<User>(`${API_BASE_URL}/auth/register`, req);
  }

  // POST /api/auth/login -> salva l'accessToken e subito dopo carica i dati dell'utente via /auth/me.
  // withCredentials: true permette di inviare e ricevere il cookie HttpOnly del refresh token.
  login(req: LoginRequest): Observable<User> {
    return this.http
      .post<LoginResponse>(`${API_BASE_URL}/auth/login`, req, {
        withCredentials: true,
      })
      .pipe(
        // tap(): esegue un effetto collaterale (salvare il token) senza alterare il valore nello stream RxJS.
        tap((res) => {
          this.setAccessToken(res.accessToken);
        }),
        // switchMap(): dopo il login concatena la seconda chiamata HTTP (fetchMe) restituendone il risultato.
        switchMap(() => this.fetchMe()),
      );
  }

  // POST /api/auth/refresh -> rinnova l'accessToken usando il cookie di refresh.
  refreshToken(): Observable<LoginResponse> {
    // Se un refresh è già partito, riusa lo stesso Observable invece di fare chiamate duplicate.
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
        // finalize(): si esegue sempre a fine chiamata (successo o errore) e libera il flag refreshInFlight$.
        finalize(() => {
          this.refreshInFlight$ = null;
        }),
        // shareReplay(1): condivide la stessa risposta tra tutti i subscriber agganciati in parallelo.
        shareReplay(1),
      );

    return this.refreshInFlight$;
  }

  // GET /api/auth/me -> legge dal backend i dati aggiornati dell'utente e li salva nel signal privato.
  fetchMe(): Observable<User> {
    return this.http.get<User>(`${API_BASE_URL}/auth/me`).pipe(
      tap((user) => {
        this._currentUser.set(user);
      }),
    );
  }

  // Aggiorna il signal privato _currentUser dopo una modifica del profilo,
  // così la navbar e gli altri componenti riflettono subito i nuovi dati.
  setCurrentUser(user: User): void {
    this._currentUser.set(user);
  }

  // POST /api/auth/logout -> invalida il refresh token lato server e pulisce sempre la sessione locale.
  logout(): Observable<void> {
    return this.http
      .post<void>(
        `${API_BASE_URL}/auth/logout`,
        {},
        { withCredentials: true },
      )
      .pipe(
        map(() => undefined),
        // Anche se la chiamata al backend fallisce, completa lo stream senza errore per fare comunque logout locale.
        catchError(() => of(undefined)),
        finalize(() => {
          this.clearSession();
        }),
      );
  }

  // Azzeramento completo dello stato utente e del token in memoria e in localStorage.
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

  // Converte un errore HTTP del backend (stringa, { text } o ApiErrorResponse) in un oggetto pronto per la UI.
  parseAuthError(err: unknown): ParsedAuthError {
    const fallbackMessage = 'Si è verificato un errore imprevisto. Riprova.';
    // Record<string, string>: dizionario chiave-valore per associare errori specifici ai campi del form.
    const fieldErrors: Record<string, string> = {};

    // Type guard "instanceof": restringe il tipo da unknown a HttpErrorResponse.
    if (!(err instanceof HttpErrorResponse)) {
      return { message: fallbackMessage, fieldErrors };
    }

    // status === 0 indica di solito backend spento, URL errato o errore di rete/CORS.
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
      // Partial<T>: rende opzionali tutte le proprietà di ApiErrorResponse per lettura sicura.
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

  // Traduce i codici di errore del backend in messaggi italiani leggibili dall'utente.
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

  // Ripristina la sessione all'avvio dell'app: prova /auth/me, e se riceve 401 tenta un refresh automatico.
  private restoreSession(): void {
    this._isLoadingUser.set(true);
    this.fetchMe()
      .pipe(
        catchError((err: unknown) => {
          if (err instanceof HttpErrorResponse && err.status === 401) {
            return this.refreshToken().pipe(switchMap(() => this.fetchMe()));
          }
          // throwError(): rilancia l'errore al catchError successivo.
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

  // Un'altra scheda ha fatto login, logout o refresh: il browser ha una sola sessione,
  // quindi anche questa scheda deve passare allo stesso utente.
  private syncWithOtherTabs(token: string | null): void {
    const previousId = this._currentUser()?.id;
    if (!token) {
      if (previousId) window.location.assign('/');
      return;
    }
    this._accessToken.set(token);
    this.fetchMe().subscribe({
      next: (user) => {
        // utente diverso: si riparte dalla home, così spariscono i dati di quello precedente
        if (user.id !== previousId) window.location.assign('/');
      },
      error: () => this.clearSession(),
    });
  }

  // Aggiorna il token sia nel signal reattivo sia in localStorage (se siamo nel browser).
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

  // Legge in sicurezza il token salvato in localStorage (restituisce null se non disponibile).
  private readTokenFromStorage(): string | null {
    try {
      return localStorage.getItem(ACCESS_TOKEN_KEY);
    } catch {
      return null;
    }
  }
}