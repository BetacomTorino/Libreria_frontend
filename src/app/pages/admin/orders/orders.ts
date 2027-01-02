import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { finalize } from 'rxjs';
import { AdminOrderService } from '../../../core/services/admin-order-service';
import {
  ConfirmDialog,
  ConfirmDialogData,
} from '../../../shared/components/confirm-dialog/confirm-dialog';
import { BookFormat } from '../../../shared/models/book';
import { Order, OrderStatus } from '../../../shared/models/order';
import { errorMessage } from '../../../shared/utils/error-message';

// TODO = ordini su cui l'admin deve ancora fare qualcosa
type OrderFilter = OrderStatus | 'TODO' | 'ALL';

interface NextStep {
  status: OrderStatus;
  label: string;
  icon: string;
}

@Component({
  imports: [
    CurrencyPipe,
    DatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
  ],
  selector: 'app-orders',
  styleUrl: './orders.css',
  templateUrl: './orders.html',
})
export class Orders implements OnInit {
  private readonly orderService = inject(AdminOrderService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly filters: { value: OrderFilter; label: string }[] = [
    { value: 'TODO', label: 'Da gestire' },
    { value: 'ALL', label: 'Tutti' },
    { value: 'PAID', label: 'Pagati' },
    { value: 'SHIPPED', label: 'Spediti' },
    { value: 'DELIVERED', label: 'Consegnati' },
    { value: 'PICKED_UP', label: 'Ritirati' },
    { value: 'COMPLETED', label: 'Completati' },
    { value: 'CANCELLED', label: 'Annullati' },
  ];
  readonly statusLabel: Record<OrderStatus, string> = {
    PAID: 'Pagato',
    SHIPPED: 'Spedito',
    DELIVERED: 'Consegnato',
    PICKED_UP: 'Ritirato',
    COMPLETED: 'Completato',
    CANCELLED: 'Annullato',
  };
  readonly formatLabel: Record<BookFormat, string> = {
    PHYSICAL: 'Cartaceo',
    EBOOK: 'Ebook',
    AUDIOBOOK: 'Audiolibro',
  };

  readonly orders = signal<Order[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly busyId = signal<number | null>(null);

  readonly search = signal('');
  readonly filter = signal<OrderFilter>('TODO');

  readonly filtered = computed(() => {
    const text = this.search().trim().toLowerCase();
    const filter = this.filter();
    const list = this.orders().filter(
      (o) =>
        (filter === 'ALL' || (filter === 'TODO' ? !!this.nextStep(o) : o.status === filter)) &&
        `#${o.id} ${o.username}`.toLowerCase().includes(text),
    );
    // tra quelli da gestire viene prima chi aspetta da più tempo
    return filter === 'TODO' ? list.reverse() : list;
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.orderService
      .list()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (list) => this.orders.set(list),
        error: (err: unknown) =>
          this.error.set(errorMessage(err, 'Impossibile caricare gli ordini.')),
      });
  }

  // Il passo successivo dipende dallo stato e dalla consegna, con le stesse regole di
  // OrderImpl.updateStatus. Restituisce null se l'ordine è concluso.
  nextStep(order: Order): NextStep | null {
    const complete: NextStep = { status: 'COMPLETED', label: 'Completa', icon: 'done_all' };
    switch (order.status) {
      case 'PAID':
        if (order.deliveryMethod === 'SHIPPING') {
          return { status: 'SHIPPED', label: 'Segna come spedito', icon: 'local_shipping' };
        }
        if (order.deliveryMethod === 'STORE_PICKUP') {
          return { status: 'PICKED_UP', label: 'Segna come ritirato', icon: 'storefront' };
        }
        return complete; // solo digitali o noleggi: niente da consegnare
      case 'SHIPPED':
        return { status: 'DELIVERED', label: 'Segna come consegnato', icon: 'home' };
      case 'DELIVERED':
      case 'PICKED_UP':
        return complete;
      default:
        return null;
    }
  }

  cancel(order: Order): void {
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
        data: {
          title: `Annullare l'ordine #${order.id}?`,
          text: 'Le copie acquistate torneranno disponibili e i noleggi collegati verranno chiusi. Non si può tornare indietro.',
          action: "Annulla l'ordine",
        },
        width: '460px',
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) this.changeStatus(order, 'CANCELLED');
      });
  }

  changeStatus(order: Order, status: OrderStatus): void {
    this.busyId.set(order.id);
    this.orderService
      .updateStatus(order.id, status)
      .pipe(finalize(() => this.busyId.set(null)))
      .subscribe({
        next: (updated) => {
          this.orders.update((list) => list.map((o) => (o.id === updated.id ? updated : o)));
          const label = this.statusLabel[updated.status].toLowerCase();
          this.snackBar.open(`Ordine #${updated.id}: ${label}.`, 'Chiudi', { duration: 4000 });
        },
        error: (err: unknown) => {
          this.snackBar.open(errorMessage(err), 'Chiudi', { duration: 4000 });
          this.load(); // forse un altro admin ha già cambiato l'ordine
        },
      });
  }
}