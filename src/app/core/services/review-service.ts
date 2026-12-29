import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { Page } from '../../shared/models/book';
import {
  Review,
  ReviewCreateRequest,
  ReviewMessage,
  ReviewMessageCreateRequest,
  ReviewMessageUpdateRequest,
  ReviewUpdateRequest,
} from '../../shared/models/review';

// Servizio singleton per gestire recensioni dei libri e conversazioni (messaggi) sotto ogni recensione.
@Injectable({ providedIn: 'root' })
export class ReviewService {
  private readonly http = inject(HttpClient);

  /* ===================== RECENSIONI ===================== */

  // GET /api/books/{bookId}/reviews -> elenco pubblico paginato (più recenti prima).
  listByBook(bookId: number, page = 0, size = 10): Observable<Page<Review>> {
    const params = new HttpParams()
      .set('page', page)
      .set('size', size)
      .set('sort', 'createdAt,desc');
    return this.http.get<Page<Review>>(`${API_BASE_URL}/books/${bookId}/reviews`, { params });
  }

  // GET /api/user/me/reviews -> recensioni scritte dall'utente autenticato.
  // Nota: nel backend /user/me/reviews è al singolare.
  listMine(): Observable<Review[]> {
    return this.http.get<Review[]>(`${API_BASE_URL}/user/me/reviews`);
  }

  // POST /api/books/{bookId}/reviews -> crea una recensione (solo acquirenti/noleggiatori, non autori del libro).
  create(bookId: number, req: ReviewCreateRequest): Observable<Review> {
    return this.http.post<Review>(`${API_BASE_URL}/books/${bookId}/reviews`, req);
  }

  // PUT /api/user/me/reviews -> modifica una propria recensione esistente.
  update(req: ReviewUpdateRequest): Observable<Review> {
    return this.http.put<Review>(`${API_BASE_URL}/user/me/reviews`, req);
  }

  // DELETE /api/user/me/reviews/{id} -> elimina una propria recensione.
  deleteMine(id: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE_URL}/user/me/reviews/${id}`);
  }

  // DELETE /api/admin/reviews/{id} -> eliminazione lato admin.
  deleteAsAdmin(id: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE_URL}/admin/reviews/${id}`);
  }

  /* ===================== MESSAGGI ===================== */

  // GET /api/reviews/{reviewId}/messages -> conversazione pubblica in ordine cronologico.
  listMessages(reviewId: number): Observable<ReviewMessage[]> {
    return this.http.get<ReviewMessage[]>(`${API_BASE_URL}/reviews/${reviewId}/messages`);
  }

  // POST /api/reviews/{reviewId}/messages -> invia un messaggio (primo dell'autore, poi alternanza).
  createMessage(reviewId: number, req: ReviewMessageCreateRequest): Observable<ReviewMessage> {
    return this.http.post<ReviewMessage>(`${API_BASE_URL}/reviews/${reviewId}/messages`, req);
  }

  // PUT /api/users/me/review-messages -> modifica il proprio messaggio (solo se è l'ultimo della conversazione).
  // Nota: nel backend /users/me/review-messages è al plurale.
  updateMessage(req: ReviewMessageUpdateRequest): Observable<ReviewMessage> {
    return this.http.put<ReviewMessage>(`${API_BASE_URL}/users/me/review-messages`, req);
  }

  // DELETE /api/admin/review-messages/{id} -> eliminazione lato admin.
  deleteMessageAsAdmin(id: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE_URL}/admin/review-messages/${id}`);
  }
}