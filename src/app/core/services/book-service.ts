import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { Book, BookInput, CatalogFilter, CatalogSort, Page } from '../../shared/models/book';

@Injectable({ providedIn: 'root' })
export class BookService {
  private readonly http = inject(HttpClient);

  search(filter: CatalogFilter = {}): Observable<Page<Book>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filter)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.http.get<Page<Book>>(`${API_BASE_URL}/books`, { params });
  }

  getById(id: number): Observable<Book> {
    return this.http.get<Book>(`${API_BASE_URL}/books/${id}`);
  }

  getByAuthor(authorId: number, sort?: CatalogSort, page = 0, size = 12): Observable<Page<Book>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (sort) {
      params = params.set('sort', sort);
    }
    return this.http.get<Page<Book>>(`${API_BASE_URL}/authors/${authorId}/books`, { params });
  }

  coverUrl(book: Pick<Book, 'coverPath'>): string | null {
    return book.coverPath ? `${API_BASE_URL}/images/${book.coverPath}` : null;
  }

  /* ===================== STUDIO AUTORE (/api/author/books) ===================== */

  // GET /api/author/books -> i libri dell'autore collegato, in tutti gli stati.
  myBooks(page = 0, size = 50): Observable<Page<Book>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<Book>>(`${API_BASE_URL}/author/books`, { params });
  }

  // POST /api/author/books -> crea una bozza; il backend aggiunge in automatico la scheda dell'autore.
  createBook(body: BookInput): Observable<Book> {
    return this.http.post<Book>(`${API_BASE_URL}/author/books`, body);
  }

  // PUT /api/author/books -> modifica un libro esistente (l'id è nel corpo).
  updateBook(body: BookInput): Observable<Book> {
    return this.http.put<Book>(`${API_BASE_URL}/author/books`, body);
  }

  // POST /api/author/books/{id}/submit -> invia in approvazione (DRAFT/REJECTED -> PENDING).
  submitBook(id: number): Observable<Book> {
    return this.http.post<Book>(`${API_BASE_URL}/author/books/${id}/submit`, {});
  }

  // POST /api/author/books/{id}/withdraw -> ritira dal catalogo (APPROVED -> WITHDRAWN).
  withdrawBook(id: number): Observable<Book> {
    return this.http.post<Book>(`${API_BASE_URL}/author/books/${id}/withdraw`, {});
  }

  // DELETE /api/author/books/{id} -> elimina una bozza o un libro respinto senza storico.
  deleteBook(id: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE_URL}/author/books/${id}`);
  }

  // POST /api/author/books/{id}/cover -> carica la copertina (JPG/PNG). Multipart, campo "file".
  uploadCover(id: number, file: File): Observable<Book> {
    const fd = new FormData();
    fd.append('file', file);
    // niente Content-Type manuale: il browser imposta boundary del multipart.
    return this.http.post<Book>(`${API_BASE_URL}/author/books/${id}/cover`, fd);
  }

  // POST /api/author/books/{id}/file -> carica il file dell'opera (PDF per ebook, MP3 per audiolibro).
  uploadContent(id: number, file: File): Observable<Book> {
    const fd = new FormData();
    fd.append('file', file);
    return this.http.post<Book>(`${API_BASE_URL}/author/books/${id}/file`, fd);
  }
}
