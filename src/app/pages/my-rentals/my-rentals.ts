import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { finalize } from 'rxjs/operators';
import { RentalService } from '../../core/services/rental-service';
import { Rental, RentalStatus } from '../../shared/models/rental';
import { BookFormat } from '../../shared/models/book';

@Component({
  selector: 'app-my-rentals',
  imports: [
    RouterLink,
    CurrencyPipe,
    DatePipe,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatChipsModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './my-rentals.html',
  styleUrl: './my-rentals.css',
})
export class MyRentals {
  private readonly rentalService = inject(RentalService);

  readonly rentals = signal<Rental[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);

  // Noleggi "aperti" in cima (in corso / da ritirare / scaduti), poi lo storico.
  private readonly openStates: ReadonlySet<RentalStatus> = new Set<RentalStatus>([
    'RESERVED',
    'SCHEDULED',
    'ACTIVE',
    'OVERDUE',
  ]);

  readonly active = computed(() =>
    this.rentals().filter((r) => this.openStates.has(r.status)),
  );
  readonly history = computed(() =>
    this.rentals().filter((r) => !this.openStates.has(r.status)),
  );

  // Sezioni mostrate nel template: solo quelle con almeno un noleggio.
  readonly groups = computed<{ title: string; items: Rental[] }[]>(() =>
    [
      { title: 'In corso', items: this.active() },
      { title: 'Storico', items: this.history() },
    ].filter((g) => g.items.length > 0),
  );

  readonly statusLabel: Record<RentalStatus, string> = {
    RESERVED: 'Prenotato',
    SCHEDULED: 'Programmato',
    ACTIVE: 'In corso',
    OVERDUE: 'In ritardo',
    RETURNED: 'Restituito',
    EXPIRED: 'Scaduto',
    TERMINATED: 'Chiuso',
    CANCELLED: 'Annullato',
  };
  readonly formatLabel: Record<BookFormat, string> = {
    PHYSICAL: 'Libro',
    EBOOK: 'Ebook',
    AUDIOBOOK: 'Audiolibro',
  };

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.rentalService
      .myRentals()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (list) => this.rentals.set(this.sort(list)),
        error: (err: unknown) => {
          const e = err as HttpErrorResponse;
          this.loadError.set(
            e?.status === 0
              ? 'Impossibile contattare il server. Riprova più tardi.'
              : 'Non è stato possibile caricare i tuoi noleggi.',
          );
        },
      });
  }

  // Ordina per scadenza/ritiro più recente prima; i senza data in fondo.
  private sort(list: Rental[]): Rental[] {
    return [...list].sort((a, b) => {
      const da = a.dueAt ?? a.startAt ?? a.pickedUpAt ?? '';
      const db = b.dueAt ?? b.startAt ?? b.pickedUpAt ?? '';
      return db.localeCompare(da);
    });
  }

  // Una penale ancora da saldare (c'è un importo ma nessuna data di pagamento).
  penaltyDue(r: Rental): boolean {
    return !!r.penaltyAmount && r.penaltyAmount > 0 && !r.penaltyPaidAt;
  }

  // Giorni alla scadenza per i noleggi in corso (negativo = già scaduto).
  daysLeft(r: Rental): number | null {
    if (!r.dueAt || r.status === 'RETURNED' || r.status === 'TERMINATED') {
      return null;
    }
    const diff = new Date(r.dueAt).getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }

  trackId(_: number, r: Rental): number {
    return r.id;
  }
}
