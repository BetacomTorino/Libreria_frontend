import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL, BACKEND_URL } from '../config/api.config';
import { Book, CatalogFilter, CatalogSort, Page } from '../../shared/folder/book';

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
    return book.coverPath ? `${BACKEND_URL}/${book.coverPath}` : null;
  }
}
