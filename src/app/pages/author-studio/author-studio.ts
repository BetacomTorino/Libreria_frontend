import { CurrencyPipe, SlicePipe, isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Observable, forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { BookService } from '../../core/services/book-service';
import { LookupService } from '../../core/services/lookup-service';
import { AuthorService } from '../../core/services/author-service';
import { Book, BookFormat, BookInput, BookStatus, Category, Genre, Language } from '../../shared/models/book';
import { AuthorProfile } from '../../shared/models/author';

@Component({
  selector: 'app-author-studio',
  imports: [
    CurrencyPipe,
    SlicePipe,
    ReactiveFormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatChipsModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './author-studio.html',
  styleUrl: './author-studio.css',
})
export class AuthorStudio {
  private readonly bookService = inject(BookService);
  private readonly lookup = inject(LookupService);
  private readonly authorService = inject(AuthorService);
  private readonly fb = inject(FormBuilder);
  private readonly snackBar = inject(MatSnackBar);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly books = signal<Book[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly busyId = signal<number | null>(null);
  readonly uploadingId = signal<number | null>(null);

  readonly categories = signal<Category[]>([]);
  readonly genres = signal<Genre[]>([]);
  readonly languages = signal<Language[]>([]);
  readonly authors = signal<AuthorProfile[]>([]);
  private myAuthorId: number | null = null;

  // null = form chiuso; 0 = nuovo libro; >0 = modifica di quel libro
  readonly editingId = signal<number | null>(null);
  readonly showForm = computed(() => this.editingId() !== null);

  readonly statusLabel: Record<BookStatus, string> = {
    DRAFT: 'Bozza',
    PENDING: 'In attesa',
    APPROVED: 'Approvato',
    REJECTED: 'Respinto',
    WITHDRAWN: 'Ritirato',
  };
  readonly formatLabel: Record<BookFormat, string> = {
    PHYSICAL: 'Libro',
    EBOOK: 'Ebook',
    AUDIOBOOK: 'Audiolibro',
  };

  readonly form = this.fb.nonNullable.group({
    isbn: ['', [Validators.required, Validators.pattern(/^\d{13}$/)]],
    title: ['', [Validators.required, Validators.maxLength(255)]],
    description: ['', [Validators.required]],
    format: ['PHYSICAL' as BookFormat, [Validators.required]],
    categoryId: [null as number | null, [Validators.required]],
    languageId: [null as number | null, [Validators.required]],
    genreIds: [[] as number[], [Validators.required, Validators.minLength(1)]],
    authorIds: [[] as number[], [Validators.required, Validators.minLength(1)]],
    publisher: ['', [Validators.required, Validators.maxLength(150)]],
    publicationDate: ['', [Validators.required]],
    purchasePrice: [null as number | null, [Validators.required, Validators.min(0)]],
    rentalPrice: [null as number | null, [Validators.required, Validators.min(0)]],
    pageCount: [null as number | null],
    durationMinutes: [null as number | null],
    availableCopies: [null as number | null],
  });

  constructor() {
    this.form.controls.format.valueChanges.subscribe((f) => this.applyFormatValidators(f));
    if (this.isBrowser) {
      this.loadAll();
    } else {
      this.loading.set(false);
    }
  }

  private loadAll(): void {
    this.loading.set(true);
    this.loadError.set(null);
    forkJoin({
      books: this.bookService.myBooks(),
      categories: this.lookup.categories(),
      genres: this.lookup.genres(),
      languages: this.lookup.languages(),
      authors: this.authorService.list(),
      me: this.authorService.getMyProfile(),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (d) => {
          this.books.set(d.books.content);
          this.categories.set(d.categories);
          this.genres.set(d.genres);
          this.languages.set(d.languages);
          this.authors.set(d.authors);
          this.myAuthorId = d.me.id;
        },
        error: (err: unknown) =>
          this.loadError.set(
            this.message(err, 'Impossibile caricare lo studio autore. Verifica di avere un profilo autore.'),
          ),
      });
  }

  private reloadBooks(): void {
    this.bookService.myBooks().subscribe({
      next: (p) => this.books.set(p.content),
      error: () => {},
    });
  }

  authorName(a: AuthorProfile): string {
    return `${a.firstName} ${a.lastName}`;
  }

  // Azioni consentite in base allo stato (allineate alle regole del backend).
  canSubmit(b: Book): boolean {
    return b.status === 'DRAFT' || b.status === 'REJECTED';
  }
  canDelete(b: Book): boolean {
    return b.status === 'DRAFT' || b.status === 'REJECTED';
  }
  canWithdraw(b: Book): boolean {
    return b.status === 'APPROVED';
  }
  canEdit(b: Book): boolean {
    return b.status !== 'WITHDRAWN' && b.status !== 'PENDING';
  }

  startCreate(): void {
    this.formError.set(null);
    this.form.reset({
      isbn: '',
      title: '',
      description: '',
      format: 'PHYSICAL',
      categoryId: null,
      languageId: null,
      genreIds: [],
      authorIds: this.myAuthorId ? [this.myAuthorId] : [],
      publisher: '',
      publicationDate: '',
      purchasePrice: null,
      rentalPrice: null,
      pageCount: null,
      durationMinutes: null,
      availableCopies: null,
    });
    this.applyFormatValidators('PHYSICAL');
    this.editingId.set(0);
  }

  startEdit(b: Book): void {
    this.formError.set(null);
    this.form.reset({
      isbn: b.isbn,
      title: b.title,
      description: b.description,
      format: b.format,
      categoryId: b.category?.id ?? null,
      languageId: b.language?.id ?? null,
      genreIds: b.genres.map((g) => g.id),
      authorIds: b.authors.map((a) => a.id),
      publisher: b.publisher,
      publicationDate: (b.publicationDate || '').slice(0, 10),
      purchasePrice: b.purchasePrice,
      rentalPrice: b.rentalPrice,
      pageCount: b.pageCount ?? null,
      durationMinutes: b.durationMinutes ?? null,
      availableCopies: b.availableCopies ?? null,
    });
    this.applyFormatValidators(b.format);
    this.editingId.set(b.id);
  }

  cancelForm(): void {
    this.editingId.set(null);
    this.formError.set(null);
  }

  // Attiva/azzera i campi numerici in base al formato (regola isFormatConsistent del backend).
  private applyFormatValidators(f: BookFormat): void {
    const { pageCount, durationMinutes, availableCopies } = this.form.controls;
    const set = (c: typeof pageCount, on: boolean, min: number) => {
      if (on) {
        c.setValidators([Validators.required, Validators.min(min)]);
      } else {
        c.clearValidators();
        c.setValue(null);
      }
      c.updateValueAndValidity({ emitEvent: false });
    };
    set(pageCount, f !== 'AUDIOBOOK', 1);
    set(durationMinutes, f === 'AUDIOBOOK', 1);
    set(availableCopies, f === 'PHYSICAL', 0);
  }

  save(): void {
    this.formError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const body: BookInput = {
      isbn: v.isbn.trim(),
      title: v.title.trim(),
      description: v.description.trim(),
      format: v.format,
      languageId: v.languageId!,
      categoryId: v.categoryId!,
      genreIds: v.genreIds,
      authorIds: v.authorIds,
      publisher: v.publisher.trim(),
      publicationDate: v.publicationDate,
      purchasePrice: Number(v.purchasePrice),
      rentalPrice: Number(v.rentalPrice),
      pageCount: v.format !== 'AUDIOBOOK' ? Number(v.pageCount) : null,
      durationMinutes: v.format === 'AUDIOBOOK' ? Number(v.durationMinutes) : null,
      availableCopies: v.format === 'PHYSICAL' ? Number(v.availableCopies) : null,
    };
    const id = this.editingId();
    if (id && id > 0) {
      body.id = id;
    }
    this.saving.set(true);
    const call = id && id > 0 ? this.bookService.updateBook(body) : this.bookService.createBook(body);
    call.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.snackBar.open(
          id && id > 0 ? 'Libro aggiornato.' : 'Bozza salvata.',
          'Chiudi',
          { duration: 3500 },
        );
        this.editingId.set(null);
        this.reloadBooks();
      },
      error: (err: unknown) => this.formError.set(this.message(err, 'Salvataggio non riuscito.')),
    });
  }

  submit(b: Book): void {
    this.run(b.id, this.bookService.submitBook(b.id), 'Inviato in approvazione.');
  }
  withdraw(b: Book): void {
    this.run(b.id, this.bookService.withdrawBook(b.id), 'Libro ritirato dal catalogo.');
  }
  remove(b: Book): void {
    this.run(b.id, this.bookService.deleteBook(b.id), 'Libro eliminato.');
  }

  // URL della copertina (null se non caricata) per la miniatura nella card.
  coverUrl(b: Book): string | null {
    return this.bookService.coverUrl(b);
  }

  onCover(ev: Event, b: Book): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.uploadingId.set(b.id);
    this.bookService
      .uploadCover(b.id, file)
      .pipe(finalize(() => this.uploadingId.set(null)))
      .subscribe({
        next: () => {
          this.snackBar.open('Copertina caricata.', 'Chiudi', { duration: 3000 });
          this.reloadBooks();
        },
        error: (err: unknown) =>
          this.snackBar.open(this.message(err, 'Caricamento copertina non riuscito.'), 'Chiudi', { duration: 4500 }),
      });
  }

  onContent(ev: Event, b: Book): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.uploadingId.set(b.id);
    this.bookService
      .uploadContent(b.id, file)
      .pipe(finalize(() => this.uploadingId.set(null)))
      .subscribe({
        next: () => {
          this.snackBar.open('File dell\u2019opera caricato.', 'Chiudi', { duration: 3000 });
          this.reloadBooks();
        },
        error: (err: unknown) =>
          this.snackBar.open(this.message(err, 'Caricamento file non riuscito.'), 'Chiudi', { duration: 4500 }),
      });
  }

  private run(id: number, obs: Observable<unknown>, ok: string): void {
    this.busyId.set(id);
    obs.pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => {
        this.snackBar.open(ok, 'Chiudi', { duration: 3500 });
        this.reloadBooks();
      },
      error: (err: unknown) => this.snackBar.open(this.message(err, 'Operazione non riuscita.'), 'Chiudi', { duration: 4500 }),
    });
  }

  private message(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 0) {
        return 'Server non raggiungibile: controlla che il backend sia attivo (porta 9090).';
      }
      const e = err.error;
      if (typeof e === 'string' && e.trim()) return e;
      if (e && typeof e === 'object') {
        const o = e as { msg?: string; code?: string };
        if (o.msg) return o.msg;
        if (o.code) return o.code;
      }
    }
    return fallback;
  }
}
