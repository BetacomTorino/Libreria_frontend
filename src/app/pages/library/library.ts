import { DatePipe } from '@angular/common';
import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { BookService } from '../../core/services/book-service';
import { CartService } from '../../core/services/cart-service';
import { LibraryService } from '../../core/services/library-service';
import { BookFormat } from '../../shared/models/book';
import { LibraryItem, RentalStatus } from '../../shared/models/library';

export type LibraryFilter = 'ALL' | 'PURCHASED' | 'RENTAL';

// Dati necessari al mini player audio in basso quando è in riproduzione un audiolibro.
interface ActiveAudio {
  bookId: number;
  title: string;
  authors: string;
  coverUrl: string | null;
  url: string;
}

// Componente standalone: dichiara in imports[] tutti i moduli e le pipe usati nel template.
@Component({
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
  ],
  selector: 'app-library',
  styleUrl: './library.css',
  templateUrl: './library.html',
})
export class Library implements OnInit, OnDestroy {
  private readonly libraryService = inject(LibraryService);
  private readonly cartService = inject(CartService);
  // Pubblico perché usato direttamente nel template per costruire l'URL della copertina.
  readonly bookService = inject(BookService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);

  // Stato reattivo della lista e del caricamento iniziale.
  readonly items = signal<LibraryItem[]>([]);
  readonly loading = signal(true);
  readonly errorMsg = signal<string | null>(null);

  // Filtri lato client (nessuna chiamata HTTP extra quando si cerca o si cambia tab).
  readonly filter = signal<LibraryFilter>('ALL');
  readonly searchQuery = signal('');

  // Tengono traccia del singolo libro in elaborazione per disabilitare solo il pulsante cliccato.
  readonly openingBookId = signal<number | null>(null);
  readonly downloadingBookId = signal<number | null>(null);
  readonly renewingBookId = signal<number | null>(null);

  // Audiolibro attualmente caricato nel player fisso in basso (null = player nascosto).
  readonly activeAudio = signal<ActiveAudio | null>(null);

  // Mappe di traduzione e icone per mostrare etichette leggibili in italiano.
  readonly formatLabel: Record<BookFormat, string> = {
    PHYSICAL: 'Cartaceo',
    EBOOK: 'Ebook',
    AUDIOBOOK: 'Audiolibro',
  };

  readonly formatIcon: Record<BookFormat, string> = {
    PHYSICAL: 'menu_book',
    EBOOK: 'tablet_mac',
    AUDIOBOOK: 'headphones',
  };

  readonly rentalStatusLabel: Record<RentalStatus, string> = {
    RESERVED: 'In attesa di ritiro',
    SCHEDULED: 'Rinnovo programmato',
    ACTIVE: 'Noleggio attivo',
    OVERDUE: 'Scaduto',
    RETURNED: 'Restituito',
    EXPIRED: 'Scaduto',
    CANCELLED: 'Annullato',
    TERMINATED: 'Terminato',
  };

  // Signal derivato: si ricalcola automaticamente quando cambiano items, filter o searchQuery.
  readonly filteredItems = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const currentFilter = this.filter();

    return this.items().filter((item) => {
      if (currentFilter === 'PURCHASED' && !item.purchased) {
        return false;
      }
      if (currentFilter === 'RENTAL' && !item.rentalId) {
        return false;
      }
      if (!q) {
        return true;
      }
      const titleMatch = item.title.toLowerCase().includes(q);
      const authorMatch = item.authors.some((a) => a.toLowerCase().includes(q));
      return titleMatch || authorMatch;
    });
  });

  // Conteggi mostrati nell'intestazione e nei pulsanti di filtro.
  readonly purchasedCount = computed(() => this.items().filter((i) => i.purchased).length);
  readonly rentalCount = computed(() => this.items().filter((i) => Boolean(i.rentalId)).length);

  ngOnInit(): void {
    this.loadLibrary();
  }

  // Rilascia l'eventuale Object URL dell'audio quando si esce dalla pagina per evitare memory leak.
  ngOnDestroy(): void {
    this.revokeActiveAudio();
  }

  loadLibrary(): void {
    this.loading.set(true);
    this.errorMsg.set(null);

    this.libraryService
      .getMyLibrary()
      // finalize() spegne lo spinner sia in caso di successo sia in caso di errore.
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (list) => this.items.set(list),
        error: (err: unknown) => {
          this.errorMsg.set(this.extractMessage(err, 'Impossibile caricare la tua libreria.'));
        },
      });
  }

  onFilterChange(value: LibraryFilter): void {
    this.filter.set(value);
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchQuery.set(value);
  }

  clearSearch(): void {
    this.searchQuery.set('');
  }

  // Apre il file digitale: gli audiolibri partono nel player integrato, gli ebook in una nuova scheda.
  openItem(item: LibraryItem): void {
    if (!item.canRead) return;

    this.openingBookId.set(item.bookId);
    this.libraryService
      .getBookFile(item.bookId)
      .pipe(finalize(() => this.openingBookId.set(null)))
      .subscribe({
        next: (res) => {
          const blob = res.body;
          if (!blob) {
            this.snackBar.open('File non disponibile.', 'Chiudi', { duration: 4000 });
            return;
          }

          if (item.format === 'AUDIOBOOK') {
            this.revokeActiveAudio();
            const url = URL.createObjectURL(blob);
            this.activeAudio.set({
              bookId: item.bookId,
              title: item.title,
              authors: item.authors.join(', '),
              coverUrl: this.bookService.coverUrl(item),
              url,
            });
            return;
          }

          const url = URL.createObjectURL(blob);
          const opened = window.open(url, '_blank', 'noopener,noreferrer');
          if (!opened) {
            this.snackBar.open(
              'Popup bloccato dal browser. Consenti le nuove schede per aprire il libro.',
              'Chiudi',
              { duration: 5000 },
            );
          }
          // Attende 60s prima di revocare l'URL così la nuova scheda ha tempo di caricare il PDF.
          window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        },
        error: (err: unknown) => {
          this.snackBar.open(
            this.extractMessage(err, 'Impossibile aprire il file del libro.'),
            'Chiudi',
            { duration: 5000 },
          );
        },
      });
  }

  // Avvia il download del file digitale creando un <a> temporaneo con attributo download.
  downloadItem(item: LibraryItem): void {
    if (!item.canDownload) return;

    this.downloadingBookId.set(item.bookId);
    this.libraryService
      .getBookFile(item.bookId)
      .pipe(finalize(() => this.downloadingBookId.set(null)))
      .subscribe({
        next: (res) => {
          const blob = res.body;
          if (!blob) {
            this.snackBar.open('File non disponibile per il download.', 'Chiudi', { duration: 4000 });
            return;
          }

          const filename = this.resolveFilename(res, item);
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
        },
        error: (err: unknown) => {
          this.snackBar.open(
            this.extractMessage(err, 'Impossibile scaricare il file del libro.'),
            'Chiudi',
            { duration: 5000 },
          );
        },
      });
  }

  // Inserisce il rinnovo del noleggio nel carrello passando renewalOfRentalId al backend.
  renewRental(item: LibraryItem): void {
    if (!item.renewable || !item.rentalId) return;

    this.renewingBookId.set(item.bookId);
    this.cartService
      .add(item.bookId, 'RENTAL', 1, item.rentalId)
      .pipe(finalize(() => this.renewingBookId.set(null)))
      .subscribe({
        next: () => {
          const ref = this.snackBar.open(
            `Rinnovo di "${item.title}" aggiunto al carrello.`,
            'Vai al carrello',
            { duration: 5000 },
          );
          ref.onAction().subscribe(() => {
            void this.router.navigate(['/cart']);
          });
        },
        error: (err: unknown) => {
          this.snackBar.open(
            this.extractMessage(err, 'Impossibile aggiungere il rinnovo al carrello.'),
            'Chiudi',
            { duration: 5000 },
          );
        },
      });
  }

  closeAudioPlayer(): void {
    this.revokeActiveAudio();
  }

  // Restituisce la classe CSS del badge sulla copertina in base allo stato del noleggio.
  rentalBadgeClass(status: RentalStatus | null | undefined): string {
    switch (status) {
      case 'ACTIVE':
        return 'badge-attivo';
      case 'OVERDUE':
      case 'EXPIRED':
        return 'badge-scaduto';
      case 'RESERVED':
      case 'SCHEDULED':
        return 'badge-attesa';
      default:
        return 'badge-neutro';
    }
  }

  private revokeActiveAudio(): void {
    const current = this.activeAudio();
    if (current) {
      URL.revokeObjectURL(current.url);
      this.activeAudio.set(null);
    }
  }

  // Estrae il nome del file dall'header Content-Disposition; se manca, lo ricava dal titolo del libro.
  private resolveFilename(res: HttpResponse<Blob>, item: LibraryItem): string {
    const disposition = res.headers.get('content-disposition');
    if (disposition) {
      const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(disposition);
      if (match?.[1]) {
        return decodeURIComponent(match[1].replace(/"/g, '').trim());
      }
    }

    const safeTitle =
      item.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/^-+|-+$/g, '') || `libro-${item.bookId}`;
    const ext = item.format === 'AUDIOBOOK' ? 'mp3' : 'pdf';
    return `${safeTitle}.${ext}`;
  }

  // Normalizza gli errori HTTP mostrando il messaggio del backend (campo msg) quando presente.
  private extractMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 0) return 'Impossibile contattare il server.';
      if (typeof err.error?.msg === 'string' && err.error.msg.trim()) {
        return err.error.msg;
      }
    }
    return fallback;
  }
}