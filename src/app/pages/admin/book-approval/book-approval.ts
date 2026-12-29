import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Observable, finalize } from 'rxjs';
import { AdminBookService } from '../../../core/services/admin-book-service';
import { BookService } from '../../../core/services/book-service';
import { Book, BookFormat } from '../../../shared/models/book';
import { errorMessage } from '../../../shared/utils/error-message';
import { RejectDialog, RejectDialogData } from './reject-dialog/reject-dialog';

@Component({
  imports: [
    CurrencyPipe,
    DatePipe,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatPaginatorModule,
    MatProgressBarModule,
  ],
  selector: 'app-book-approval',
  styleUrl: './book-approval.css',
  templateUrl: './book-approval.html',
})
export class BookApproval implements OnInit {
  private readonly adminBooks = inject(AdminBookService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  readonly bookService = inject(BookService);

  readonly pageSize = 10;
  readonly books = signal<Book[]>([]);
  readonly total = signal(0);
  readonly pageIndex = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  // id del libro su cui è in corso un'operazione: disabilita i suoi pulsanti
  readonly busyId = signal<number | null>(null);

  readonly formatLabel: Record<BookFormat, string> = {
    PHYSICAL: 'Cartaceo',
    EBOOK: 'Ebook',
    AUDIOBOOK: 'Audiolibro',
  };

  ngOnInit(): void {
    this.load(0);
  }

  load(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.adminBooks
      .listPending(page, this.pageSize)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => {
          this.books.set(res.content);
          this.total.set(res.page.totalElements);
          this.pageIndex.set(res.page.number);
        },
        error: (err: unknown) => this.error.set(errorMessage(err, 'Impossibile caricare i libri.')),
      });
  }

  approve(book: Book): void {
    this.run(book, this.adminBooks.approve(book.id), `«${book.title}» è ora in catalogo.`);
  }

  reject(book: Book): void {
    // la dialog restituisce il motivo, oppure undefined se si annulla
    this.dialog
      .open<RejectDialog, RejectDialogData, string>(RejectDialog, {
        data: {
          title: `Rifiuta «${book.title}»`,
          hint: "L'autore leggerà il motivo, potrà correggere il libro e inviarlo di nuovo.",
        },
        width: '480px',
      })
      .afterClosed()
      .subscribe((reason) => {
        if (reason) {
          this.run(book, this.adminBooks.reject(book.id, reason), `«${book.title}» è stato rifiutato.`);
        }
      });
  }

  openFile(book: Book): void {
    // la scheda si apre subito, durante il click: dopo la risposta il browser la bloccherebbe
    const tab = window.open('', '_blank');
    this.busyId.set(book.id);
    this.adminBooks
      .getFile(book.id)
      .pipe(finalize(() => this.busyId.set(null)))
      .subscribe({
        next: (file) => {
          const url = URL.createObjectURL(file);
          if (tab) tab.location.href = url;
          // dopo un minuto la scheda ha già caricato il file: si libera la memoria
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
        },
        error: (err: unknown) => {
          tab?.close();
          this.notify(errorMessage(err, 'Il file di questo libro non si trova sul server.'));
        },
      });
  }

  authorsOf(book: Book): string {
    return book.authors.map((a) => `${a.firstName} ${a.lastName}`).join(', ');
  }

  // parte comune di approvazione e rifiuto
  private run(book: Book, action: Observable<Book>, message: string): void {
    this.busyId.set(book.id);
    action.pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => {
        this.notify(message);
        // se era l'ultimo libro della pagina si torna a quella precedente
        const last = this.books().length === 1 && this.pageIndex() > 0;
        this.load(last ? this.pageIndex() - 1 : this.pageIndex());
      },
      error: (err: unknown) => this.notify(errorMessage(err)),
    });
  }

  private notify(message: string): void {
    this.snackBar.open(message, 'Chiudi', { duration: 4000 });
  }
}