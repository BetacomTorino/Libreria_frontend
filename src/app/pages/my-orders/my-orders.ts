import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { OrderService } from '../../core/services/order-service';
import { BookFormat } from '../../shared/models/book';
import { ItemType } from '../../shared/models/cart';
import { DeliveryMethod, Order, OrderStatus } from '../../shared/models/order';
import { errorMessage } from '../../shared/utils/error-message';
import { CancelOrderDialog, CancelOrderDialogData } from './cancel-order-dialog/cancel-order-dialog';

// Filtri rapidi esposti sopra la lista ordini.
type OrderFilter = 'ALL' | 'PAID' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

interface FilterOption {
  value: OrderFilter;
  label: string;
}

@Component({
  selector: 'app-my-orders',
  imports: [
    RouterLink,
    CurrencyPipe,
    DatePipe,
    MatCardModule,
    MatButtonModule,
    MatDividerModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './my-orders.html',
  styleUrl: './my-orders.css',
})
export class MyOrders {
  private readonly orderService = inject(OrderService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  // Stato principale della pagina gestito tramite signal.
  readonly orders = signal<Order[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly activeFilter = signal<OrderFilter>('ALL');

  // ID degli ordini attualmente espansi e ID dell'ordine in fase di annullamento.
  readonly expandedIds = signal<ReadonlySet<number>>(new Set());
  readonly cancellingId = signal<number | null>(null);

  readonly filterOptions: readonly FilterOption[] = [
    { value: 'ALL', label: 'Tutti' },
    { value: 'PAID', label: 'Pagati' },
    { value: 'IN_PROGRESS', label: 'In consegna' },
    { value: 'COMPLETED', label: 'Completati' },
    { value: 'CANCELLED', label: 'Annullati' },
  ];

  // Etichette localizzate per gli stati e i campi enumerati dal backend.
  readonly statusLabel: Record<OrderStatus, string> = {
    PAID: 'Pagato',
    SHIPPED: 'Spedito',
    DELIVERED: 'Consegnato',
    PICKED_UP: 'Ritirato',
    COMPLETED: 'Completato',
    CANCELLED: 'Annullato',
  };

  readonly deliveryLabel: Record<DeliveryMethod, string> = {
    SHIPPING: 'Spedizione a casa',
    STORE_PICKUP: 'Ritiro in negozio',
  };

  readonly formatLabel: Record<BookFormat, string> = {
    PHYSICAL: 'Libro',
    EBOOK: 'Ebook',
    AUDIOBOOK: 'Audiolibro',
  };

  readonly itemTypeLabel: Record<ItemType, string> = {
    PURCHASE: 'Acquisto',
    RENTAL: 'Noleggio',
  };

  // Lista filtrata in modo reattivo in base al filtro selezionato.
  readonly filteredOrders = computed(() => {
    const filter = this.activeFilter();
    const list = this.orders();

    switch (filter) {
      case 'PAID':
        return list.filter((o) => o.status === 'PAID');
      case 'IN_PROGRESS':
        return list.filter((o) => o.status === 'SHIPPED');
      case 'COMPLETED':
        return list.filter(
          (o) =>
            o.status === 'DELIVERED' || o.status === 'PICKED_UP' || o.status === 'COMPLETED',
        );
      case 'CANCELLED':
        return list.filter((o) => o.status === 'CANCELLED');
      default:
        return list;
    }
  });

  constructor() {
    this.load();
  }

  // Carica gli ordini dell'utente autenticato tramite GET /api/orders.
  load(): void {
    this.loading.set(true);
    this.loadError.set(null);

    this.orderService
      .myOrders()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (list) => {
          const sorted = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          this.orders.set(sorted);

          // Espande automaticamente il primo ordine al caricamento iniziale per mostrare subito gli articoli.
          if (sorted.length > 0 && this.expandedIds().size === 0) {
            this.expandedIds.set(new Set([sorted[0].id]));
          }
        },
        error: (err: unknown) => {
          this.loadError.set(errorMessage(err, 'Non è stato possibile caricare i tuoi ordini.'));
        },
      });
  }

  setFilter(filter: OrderFilter): void {
    this.activeFilter.set(filter);
  }

  isExpanded(orderId: number): boolean {
    return this.expandedIds().has(orderId);
  }

  // Crea un nuovo Set per notificare correttamente il cambio ai signal Angular.
  toggleExpanded(orderId: number): void {
    const next = new Set(this.expandedIds());
    if (next.has(orderId)) {
      next.delete(orderId);
    } else {
      next.add(orderId);
    }
    this.expandedIds.set(next);
  }

  // Formatta l'indirizzo di spedizione fotografato nell'ordine al momento del checkout.
  formatAddress(order: Order): string {
    const parts = [order.shippingStreet, order.shippingZipCode, order.shippingCity].filter(
      (part): part is string => !!part,
    );
    const base = parts.join(', ');
    return order.shippingProvince ? `${base} (${order.shippingProvince})` : base;
  }

  // Apre il dialog di conferma e, se approvato, invia POST /api/orders/{id}/cancel.
  requestCancel(order: Order): void {
    if (order.status !== 'PAID' || this.cancellingId() !== null) {
      return;
    }

    const ref = this.dialog.open<CancelOrderDialog, CancelOrderDialogData, boolean>(
      CancelOrderDialog,
      {
        width: '420px',
        data: { orderId: order.id },
      },
    );

    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed) return;
      this.cancelOrder(order.id);
    });
  }

  private cancelOrder(orderId: number): void {
    this.cancellingId.set(orderId);

    this.orderService
      .cancel(orderId)
      .pipe(finalize(() => this.cancellingId.set(null)))
      .subscribe({
        next: (updated) => {
          // Sostituisce solo l'ordine aggiornato mantenendo filtri e ordini espansi.
          this.orders.update((list) => list.map((o) => (o.id === updated.id ? updated : o)));
          this.snackBar.open(`Ordine #${updated.id} annullato.`, 'Chiudi', { duration: 4000 });
        },
        error: (err: unknown) => {
          this.snackBar.open(
            errorMessage(err, 'Impossibile annullare l’ordine.'),
            'Chiudi',
            { duration: 5000 },
          );
        },
      });
  }

  // Conteggio rapido degli ordini per ciascun filtro mostrato nei pulsanti.
  countFor(filter: OrderFilter): number {
    const list = this.orders();
    switch (filter) {
      case 'PAID':
        return list.filter((o) => o.status === 'PAID').length;
      case 'IN_PROGRESS':
        return list.filter((o) => o.status === 'SHIPPED').length;
      case 'COMPLETED':
        return list.filter(
          (o) =>
            o.status === 'DELIVERED' || o.status === 'PICKED_UP' || o.status === 'COMPLETED',
        ).length;
      case 'CANCELLED':
        return list.filter((o) => o.status === 'CANCELLED').length;
      default:
        return list.length;
    }
  }
}