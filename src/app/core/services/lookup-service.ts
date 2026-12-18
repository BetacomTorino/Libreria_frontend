import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { Category, Genre, Language } from '../../shared/folder/book';

@Injectable({ providedIn: 'root' })
export class LookupService {
  private readonly http = inject(HttpClient);

  private readonly categories$ = this.http
    .get<Category[]>(`${API_BASE_URL}/categories`)
    .pipe(shareReplay(1));

  private readonly genres$ = this.http
    .get<Genre[]>(`${API_BASE_URL}/genres`)
    .pipe(shareReplay(1));

  private readonly languages$ = this.http
    .get<Language[]>(`${API_BASE_URL}/languages`)
    .pipe(shareReplay(1));

  categories(): Observable<Category[]> {
    return this.categories$;
  }

  genres(): Observable<Genre[]> {
    return this.genres$;
  }

  languages(): Observable<Language[]> {
    return this.languages$;
  }
}
