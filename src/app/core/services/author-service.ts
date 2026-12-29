import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AuthorProfile, AuthorRequest, AuthorRequestInput } from '../../shared/models/author';
import { API_BASE_URL } from '../config/api.config';

// Servizio singleton per leggere l'elenco pubblico degli autori e gestire le richieste di diventare autore.
@Injectable({ providedIn: 'root' })
export class AuthorService {
  private readonly http = inject(HttpClient);

  // GET /api/authors -> elenco pubblico delle schede autore (usato nel profilo per rivendicare una scheda).
  list(): Observable<AuthorProfile[]> {
    return this.http.get<AuthorProfile[]>(`${API_BASE_URL}/authors`);
  }

  // GET /api/authors/{id} -> scheda pubblica di un singolo autore (pagina pubblica autore).
  getById(id: number): Observable<AuthorProfile> {
    return this.http.get<AuthorProfile>(`${API_BASE_URL}/authors/${id}`);
  }

  // GET /api/author/me -> scheda autore collegata all'utente loggato (usata es. per sapere se è autore di un libro).
  getMyProfile(): Observable<AuthorProfile> {
    return this.http.get<AuthorProfile>(`${API_BASE_URL}/author/me`);
  }

  // URL assoluto della foto dell'autore, o null se non impostata.
  photoUrl(author: Pick<AuthorProfile, 'photoPath'>): string | null {
    return author.photoPath ? `${API_BASE_URL}/images/${author.photoPath}` : null;
  }

  // GET /api/author-requests -> storico delle richieste inviate dall'utente loggato.
  listMyRequests(): Observable<AuthorRequest[]> {
    return this.http.get<AuthorRequest[]>(`${API_BASE_URL}/author-requests`);
  }

  // POST /api/author-requests -> invia una nuova richiesta autore; il backend restituisce la richiesta creata (201).
  createRequest(req: AuthorRequestInput): Observable<AuthorRequest> {
    return this.http.post<AuthorRequest>(`${API_BASE_URL}/author-requests`, req);
  }

  // DELETE /api/author-requests/{id} -> ritira una richiesta ancora in stato PENDING.
  withdrawRequest(id: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE_URL}/author-requests/${id}`);
  }
}