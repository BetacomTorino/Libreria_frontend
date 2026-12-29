import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';
import { Rental, RentalStatus } from '../../shared/models/rental';

@Injectable({ providedIn: 'root' })
export class RentalService {
  private readonly http = inject(HttpClient);

  // GET /api/rentals -> i noleggi dell'utente collegato. Filtro opzionale per stato.
  myRentals(status?: RentalStatus): Observable<Rental[]> {
    let params = new HttpParams();
    if (status) {
      params = params.set('status', status);
    }
    return this.http.get<Rental[]>(`${API_BASE_URL}/rentals`, { params });
  }

  // GET /api/rentals/{id} -> dettaglio di un mio noleggio.
  myRental(id: number): Observable<Rental> {
    return this.http.get<Rental>(`${API_BASE_URL}/rentals/${id}`);
  }
}
