import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { tap } from 'rxjs';
import { CartItem, ItemType } from '../../shared/models/cart';
import { API_BASE_URL } from '../config/api.config';
import { AuthService } from './auth-service';

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${API_BASE_URL}/cart`;

  readonly items = signal<CartItem[]>([]);
  // numero di libri, per il pallino sull'icona
  readonly count = computed(() => this.items().reduce((s, i) => s + i.quantity, 0));
  // totale da pagare
  readonly total = computed(() => this.items().reduce((s, i) => s + i.subtotal, 0));

  constructor() {
    // login = carica il carrello, logout = svuotalo
    effect(() => {
      if (this.auth.isAuthenticated()) {
        this.load();
      } else {
        this.items.set([]);
      }
    });
  }

  load(): void {
    this.http.get<CartItem[]>(this.url).subscribe({
      next: (r) => this.items.set(r),
      error: (e) => console.log(e),
    });
  }

  add(bookId: number, type: ItemType, quantity = 1) {
    return this.http
      .post<CartItem>(this.url, { bookId, type, quantity })
      .pipe(tap(() => this.load()));
  }

  updateQuantity(id: number, quantity: number) {
    return this.http
      .put<CartItem>(this.url, { id, quantity })
      .pipe(tap(() => this.load()));
  }

  remove(id: number) {
    return this.http
      .delete<void>(`${this.url}/${id}`)
      .pipe(tap(() => this.load()));
  }

  clear() {
    return this.http
      .delete<void>(this.url)
      .pipe(tap(() => this.items.set([])));
  }
}