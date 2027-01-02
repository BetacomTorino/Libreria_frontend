import { HttpClient } from '@angular/common/http';
import { Injectable,inject } from '@angular/core';
import { CartService } from './cart-service';
import { API_BASE_URL } from '../config/api.config';
import { Observable, tap } from 'rxjs';
import { CheckoutRequest, Order } from '../../shared/models/order';

@Injectable({providedIn: 'root'})
export class OrderService {
    private readonly http = inject(HttpClient);
    private readonly cart = inject(CartService);
    private readonly url = `${API_BASE_URL}/orders`;

    //POST crea l'ordine,il backend svuota il carrello
    checkout(req: CheckoutRequest): Observable<Order>{
        return this.http
          .post<Order>(`${this.url}/checkout`, req)
          .pipe(tap(() =>this.cart.load()));
    }

    //GET i miei ordini
    myOrders(): Observable<Order[]>{
        return this.http.get<Order[]>(this.url);
    }

    //GET dettaglio ordine dell'utente autenticato (qualsiasi stato)
    getById(id:number): Observable<Order>{
        return this.http.get<Order>(`${this.url}/${id}`);
    }

    //POST solo se l'ordine è PAID
    cancel(id:number): Observable<Order>{
        return this.http.post<Order>(`${this.url}/${id}/cancel`, {});
    }
}