import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { User } from '../../shared/models/auth';
import { UserPasswordRequest, UserProfileRequest } from '../../shared/models/user';
import { API_BASE_URL } from '../config/api.config';

// Servizio singleton (disponibile in tutta l'app) per gestire il profilo dell'utente autenticato.
// Il token JWT viene aggiunto automaticamente da authInterceptor per tutte le chiamate verso API_BASE_URL.
@Injectable({ providedIn: 'root' })
export class UserService {
  // inject() è la sintassi moderna di Angular per la Dependency Injection (alternativa al costruttore).
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/users/me`;

  // GET /api/users/me -> restituisce un Observable che emette i dati completi dell'utente loggato.
  getMyProfile(): Observable<User> {
    return this.http.get<User>(this.url);
  }

  // PUT /api/users/me -> invia i dati aggiornati nel body JSON e riceve l'utente aggiornato.
  updateMyProfile(req: UserProfileRequest): Observable<User> {
    return this.http.put<User>(this.url, req);
  }

  // PATCH /api/users/me/password -> aggiornamento parziale della sola password; risposta 204 (void).
  changeMyPassword(req: UserPasswordRequest): Observable<void> {
    return this.http.patch<void>(`${this.url}/password`, req);
  }

  // DELETE /api/users/me -> disattiva l'account dell'utente loggato (soft delete lato backend).
  deactivateMyAccount(): Observable<void> {
    return this.http.delete<void>(this.url);
  }
}