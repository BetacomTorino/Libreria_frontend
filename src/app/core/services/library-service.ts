import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { LibraryItem } from '../../shared/models/library';

// Service singleton per gestire "La mia libreria" dell'utente autenticato.
@Injectable({ providedIn: 'root' })
export class LibraryService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/library`;
  private readonly filesUrl = `${API_BASE_URL}/files`;

  // Recupera libri acquistati e noleggi visibili dell'utente (identificato dal token JWT lato backend).
  getMyLibrary(): Observable<LibraryItem[]> {
    return this.http.get<LibraryItem[]>(this.url);
  }

  // Scarica il file digitale (PDF o MP3) come Blob tramite HttpClient:
  // così passa da authInterceptor e include l'header Authorization (un normale <a href> non lo invierebbe).
  // observe: 'response' serve per leggere anche l'header Content-Disposition con il nome del file.
  getBookFile(bookId: number): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.filesUrl}/${bookId}`, {
      observe: 'response',
      responseType: 'blob',
    });
  }
}