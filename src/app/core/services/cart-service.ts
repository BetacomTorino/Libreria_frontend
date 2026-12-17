import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { CartEntry, CartItemType, CatalogBook } from '../../shared/models/shelf.model';

const CART_STORAGE_KEY = 'ocra.cart.v1';

export const CART_TYPE_LABELS: Record<CartItemType, string> = {
  PURCHASE: 'Acquisto',
  RENTAL: 'Noleggio',
};

@Injectable({
  providedIn: 'root',
})
export class CartService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private nextId = 1;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  readonly items = signal<CartEntry[]>([]);
  readonly drawerOpen = signal<boolean>(false);
  readonly toast = signal<{ text: string; showCartLink: boolean } | null>(null);

  readonly totalCount = computed<number>(() =>
    this.items().reduce((sum, item) => sum + item.quantity, 0)
  );

  readonly totalAmount = computed<number>(() =>
    this.items().reduce((sum, item) => sum + this.getUnitPrice(item) * item.quantity, 0)
  );

  constructor() {
    if (this.isBrowser) {
      try {
        const saved = window.localStorage.getItem(CART_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as CartEntry[];
          if (Array.isArray(parsed)) {
            this.items.set(parsed);
            this.nextId = parsed.reduce((max, e) => Math.max(max, e.id), 0) + 1;
          }
        }
      } catch {
        // Ignora errori di lettura da localStorage
      }
    }
  }

  getUnitPrice(entry: CartEntry): number {
    return entry.type === 'RENTAL' ? entry.book.rentalPrice : entry.book.purchasePrice;
  }

  findEntry(bookId: number, type: CartItemType): CartEntry | undefined {
    return this.items().find((entry) => entry.book.id === bookId && entry.type === type);
  }

  addItem(book: CatalogBook, type: CartItemType, silent = false): boolean {
    if (book.availableCopies === 0) {
      if (!silent) {
        this.showToast('Copie esaurite per questo titolo');
      }
      return false;
    }

    const existing = this.findEntry(book.id, type);
    const isPhysicalPurchase = type === 'PURCHASE' && book.format === 'PHYSICAL';

    if (existing) {
      if (!isPhysicalPurchase) {
        if (!silent) {
          this.showToast('Questo titolo è già nel carrello', true);
        }
        return false;
      }
      if (book.availableCopies !== null && existing.quantity + 1 > book.availableCopies) {
        if (!silent) {
          this.showToast('Copie disponibili insufficienti');
        }
        return false;
      }

      this.items.update((list) =>
        list.map((entry) =>
          entry.id === existing.id ? { ...entry, quantity: entry.quantity + 1 } : entry
        )
      );
    } else {
      const entry: CartEntry = {
        id: this.nextId++,
        book,
        type,
        quantity: 1,
      };
      this.items.update((list) => [...list, entry]);
    }

    this.persist();
    if (!silent) {
      this.showToast(`${CART_TYPE_LABELS[type]} aggiunto al carrello`, true);
    }
    return true;
  }

  addBundle(books: CatalogBook[], count: number, genreName: string): void {
    const candidates = books.filter((b) => b.availableCopies !== 0).slice(0, count);
    let added = 0;
    for (const book of candidates) {
      if (this.addItem(book, 'PURCHASE', true)) {
        added++;
      }
    }
    if (added > 0) {
      const label = added === 1 ? '1 libro aggiunto' : `${added} libri aggiunti`;
      this.showToast(`Collana ${genreName}: ${label}`, true);
    } else {
      this.showToast('I libri di questa collana sono già tutti nel carrello', true);
    }
  }

  updateQuantity(entryId: number, newQuantity: number): void {
    if (newQuantity <= 0) {
      this.items.update((list) => list.filter((entry) => entry.id !== entryId));
      this.persist();
      return;
    }

    const current = this.items().find((entry) => entry.id === entryId);
    if (!current) {
      return;
    }

    if (
      current.book.format === 'PHYSICAL' &&
      current.book.availableCopies !== null &&
      newQuantity > current.book.availableCopies
    ) {
      this.showToast('Copie disponibili insufficienti');
      return;
    }

    this.items.update((list) =>
      list.map((entry) => (entry.id === entryId ? { ...entry, quantity: newQuantity } : entry))
    );
    this.persist();
  }

  openDrawer(): void {
    this.toast.set(null);
    this.drawerOpen.set(true);
  }

  closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  showToast(text: string, showCartLink = false): void {
    this.toast.set({ text, showCartLink });
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    if (this.isBrowser) {
      this.toastTimer = setTimeout(() => {
        this.toast.set(null);
      }, 4200);
    }
  }

  private persist(): void {
    if (!this.isBrowser) {
      return;
    }
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(this.items()));
    } catch {
      // Ignora errori di scrittura
    }
  }
}