import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Order, OrderStatus } from '../../shared/models/order';
import { API_BASE_URL } from '../config/api.config';

// Chiamate dell'area admin sugli ordini.
@Injectable({ providedIn: 'root' })
export class AdminOrderService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/admin/orders`;

  // tutti gli ordini, dal più recente
  list(): Observable<Order[]> {
    return this.http.get<Order[]>(this.url);
  }

  // il backend rifiuta i passaggi di stato non ammessi (409)
  updateStatus(id: number, status: OrderStatus): Observable<Order> {
    return this.http.patch<Order>(`${this.url}/${id}/status`, { status });
  }
}