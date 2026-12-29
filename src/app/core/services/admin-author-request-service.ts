import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AuthorRequest, RequestStatus } from '../../shared/models/author';
import { API_BASE_URL } from '../config/api.config';

// Chiamate dell'area admin sulle richieste per diventare autore.
@Injectable({ providedIn: 'root' })
export class AdminAuthorRequestService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/admin/author-requests`;

  list(status: RequestStatus): Observable<AuthorRequest[]> {
    return this.http.get<AuthorRequest[]>(this.url, { params: { status } });
  }

  // l'utente diventa AUTHOR e viene collegato alla scheda indicata, o a una nuova
  approve(id: number): Observable<AuthorRequest> {
    return this.http.patch<AuthorRequest>(`${this.url}/${id}/decision`, { status: 'APPROVED' });
  }

  reject(id: number, rejectionReason: string): Observable<AuthorRequest> {
    return this.http.patch<AuthorRequest>(`${this.url}/${id}/decision`, {
      status: 'REJECTED',
      rejectionReason,
    });
  }
}