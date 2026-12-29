import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs/operators';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AuthorService } from '../../core/services/author-service';
import { BookService } from '../../core/services/book-service';
import { AuthorProfile } from '../../shared/models/author';
import { Book } from '../../shared/models/book';

@Component({
  selector: 'app-author-public',
  imports: [
    RouterLink,
    CurrencyPipe,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './author-public.html',
  styleUrl: './author-public.css',
})
export class AuthorPublic {
  private readonly route = inject(ActivatedRoute);
  private readonly authorService = inject(AuthorService);
  private readonly bookService = inject(BookService);

  // L'id dell'autore dall'URL; si aggiorna se si naviga da un autore all'altro.
  private readonly id = toSignal(
    this.route.paramMap.pipe(map((p) => Number(p.get('id')))),
    { initialValue: Number(this.route.snapshot.paramMap.get('id')) },
  );

  readonly author = signal<AuthorProfile | null>(null);
  readonly books = signal<Book[]>([]);
  readonly loading = signal(true);
  readonly booksLoading = signal(true);
  readonly notFound = signal(false);
  readonly loadError = signal<string | null>(null);

  readonly fullName = computed(() => {
    const a = this.author();
    return a ? `${a.firstName} ${a.lastName}`.trim() : '';
  });
  readonly initials = computed(() => {
    const a = this.author();
    if (!a) return '';
    return `${a.firstName?.[0] ?? ''}${a.lastName?.[0] ?? ''}`.toUpperCase();
  });

  private loadedFor: number | null = null;

  constructor() {
    // Ricarica quando cambia l'id nell'URL.
    this.route.paramMap.subscribe(() => {
      const current = this.id();
      if (Number.isFinite(current) && current > 0 && current !== this.loadedFor) {
        this.load(current);
      } else if (!Number.isFinite(current) || current <= 0) {
        this.notFound.set(true);
        this.loading.set(false);
        this.booksLoading.set(false);
      }
    });
  }

  private load(id: number): void {
    this.loadedFor = id;
    this.loading.set(true);
    this.booksLoading.set(true);
    this.notFound.set(false);
    this.loadError.set(null);
    this.author.set(null);
    this.books.set([]);

    this.authorService.getById(id).subscribe({
      next: (a) => {
        this.author.set(a);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const e = err as HttpErrorResponse;
        if (e?.status === 404) {
          this.notFound.set(true);
        } else {
          this.loadError.set('Non è stato possibile caricare la scheda autore.');
        }
      },
    });

    this.bookService.getByAuthor(id, 'NEWEST', 0, 24).subscribe({
      next: (page) => {
        this.books.set(page.content);
        this.booksLoading.set(false);
      },
      error: () => {
        this.books.set([]);
        this.booksLoading.set(false);
      },
    });
  }

  photoUrl(a: AuthorProfile): string | null {
    return this.authorService.photoUrl(a);
  }

  coverUrl(b: Book): string | null {
    return this.bookService.coverUrl(b);
  }
}
