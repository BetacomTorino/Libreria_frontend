import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Book, Page } from '../../shared/models/book';
import { API_BASE_URL } from '../config/api.config';

// Chiamate dell'area admin sui libri. Il token lo aggiunge authInterceptor.
@Injectable({ providedIn: 'root' })
export class AdminBookService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/admin/books`;

  // libri in attesa, dal più vecchio
  listPending(page = 0, size = 10): Observable<Page<Book>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<Book>>(`${this.url}/pending`, { params });
  }

  approve(id: number): Observable<Book> {
    return this.http.post<Book>(`${this.url}/${id}/approve`, null);
  }

  reject(id: number, reason: string): Observable<Book> {
    return this.http.post<Book>(`${this.url}/${id}/reject`, { reason });
  }

  // PDF o MP3: serve il token, quindi non basta un link diretto al file
  getFile(bookId: number): Observable<Blob> {
    return this.http.get(`${API_BASE_URL}/files/${bookId}`, { responseType: 'blob' });
  }
}