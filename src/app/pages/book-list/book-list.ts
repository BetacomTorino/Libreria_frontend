import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorIntl, MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, ParamMap, Params, Router, RouterLink } from '@angular/router';
import { Observable, Subject, catchError, debounceTime, distinctUntilChanged, finalize, map, of, switchMap, tap } from 'rxjs';
import { AuthService } from '../../core/services/auth-service';
import { BookService } from '../../core/services/book-service';
import { CartService } from '../../core/services/cart-service';
import { LookupService } from '../../core/services/lookup-service';
import {
  Book,
  BookFormat,
  CatalogFilter,
  CatalogSort,
  Page,
} from '../../shared/models/book';

const FORMATS: { value: BookFormat; label: string; icon: string }[] = [
  { value: 'PHYSICAL', label: 'Cartaceo', icon: 'menu_book' },
  { value: 'EBOOK', label: 'Ebook', icon: 'tablet_android' },
  { value: 'AUDIOBOOK', label: 'Audiolibro', icon: 'headphones' },
];

const SORTS: { value: CatalogSort; label: string }[] = [
  { value: 'TITLE', label: 'Titolo (A-Z)' },
  { value: 'NEWEST', label: 'Più recenti' },
  { value: 'PRICE_ASC', label: 'Prezzo crescente' },
  { value: 'PRICE_DESC', label: 'Prezzo decrescente' },
];

const PAGE_SIZES = [12, 24, 48];
const DEFAULT_PAGE_SIZE = 12;

function italianPaginator(): MatPaginatorIntl {
  const intl = new MatPaginatorIntl();
  intl.itemsPerPageLabel = 'Libri per pagina';
  intl.nextPageLabel = 'Pagina successiva';
  intl.previousPageLabel = 'Pagina precedente';
  intl.firstPageLabel = 'Prima pagina';
  intl.lastPageLabel = 'Ultima pagina';
  intl.getRangeLabel = (page, pageSize, length) => {
    if (length === 0) return '0 di 0';
    const start = page * pageSize + 1;
    const end = Math.min(start + pageSize - 1, length);
    return `${start}–${end} di ${length}`;
  };
  return intl;
}

@Component({
  imports: [
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatSlideToggleModule,
  ],
  providers: [{ provide: MatPaginatorIntl, useFactory: italianPaginator }],
  selector: 'app-book-list',
  styleUrl: './book-list.css',
  templateUrl: './book-list.html',
})
export class BookList {
  private readonly bookService = inject(BookService);
  private readonly lookup = inject(LookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly cart = inject(CartService);
  private readonly snackBar = inject(MatSnackBar);

  readonly formats = FORMATS;
  readonly sorts = SORTS;
  readonly pageSizes = PAGE_SIZES;

  readonly categories = toSignal(this.lookup.categories().pipe(catchError(() => of([]))), {
    initialValue: [],
  });
  readonly genres = toSignal(this.lookup.genres().pipe(catchError(() => of([]))), {
    initialValue: [],
  });
  readonly languages = toSignal(this.lookup.languages().pipe(catchError(() => of([]))), {
    initialValue: [],
  });

  readonly filter = signal<CatalogFilter>({});
  readonly result = signal<Page<Book> | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly brokenCovers = signal<ReadonlySet<number>>(new Set());
  readonly busyBooks = signal<ReadonlySet<number>>(new Set());

  readonly books = computed(() => this.result()?.content ?? []);
  readonly total = computed(() => this.result()?.page.totalElements ?? 0);
  readonly hasActiveFilters = computed(() => {
    const { page, size, sort, ...rest } = this.filter();
    return Object.values(rest).some((v) => v !== undefined);
  });

  searchText = '';
  minPriceText: number | null = null;
  maxPriceText: number | null = null;

  private readonly searchInput$ = new Subject<string>();
  private readonly priceInput$ = new Subject<void>();

  constructor() {
    this.route.queryParamMap
      .pipe(
        map((params) => this.fromParams(params)),
        tap((f) => {
          this.filter.set(f);
          this.searchText = f.q ?? '';
          this.minPriceText = f.minPrice ?? null;
          this.maxPriceText = f.maxPrice ?? null;
          this.loading.set(true);
          this.error.set(null);
        }),
        switchMap((f) =>
          this.bookService.search(f).pipe(
            map((page) => ({ page, error: null as string | null })),
            catchError(() =>
              of({
                page: null,
                error:
                  'Impossibile caricare il catalogo. Verifica che il backend sia attivo sulla porta 9090.',
              }),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ page, error }) => {
        this.result.set(page);
        this.error.set(error);
        this.loading.set(false);
      });

    this.searchInput$
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((q) => this.update({ q: q.trim() || undefined }));

    this.priceInput$
      .pipe(debounceTime(500), takeUntilDestroyed())
      .subscribe(() =>
        this.update({
          minPrice: this.validPrice(this.minPriceText),
          maxPrice: this.validPrice(this.maxPriceText),
        }),
      );
  }

  onSearch(text: string): void {
    this.searchInput$.next(text);
  }

  onPriceChange(): void {
    this.priceInput$.next();
  }

  onPage(event: PageEvent): void {
    this.update({ page: event.pageIndex, size: event.pageSize }, false);
  }

  update(changes: Partial<CatalogFilter>, resetPage = true): void {
    const next: CatalogFilter = { ...this.filter(), ...changes };
    if (resetPage) {
      next.page = undefined;
    }
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: this.toParams(next),
    });
  }

  clearFilters(): void {
    const { sort, size } = this.filter();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: this.toParams({ sort, size }),
    });
  }

  addToCart(book: Book): void {
    if (!this.ensureLoggedIn()) return;
    this.addPurchase(book).subscribe({
      next: () => {
        const ref = this.snackBar.open(`«${book.title}» aggiunto al carrello`, 'Vai al carrello', {
          duration: 4000,
        });
        ref.onAction().subscribe(() => this.router.navigate(['/cart']));
      },
      error: (err: unknown) => this.showError(err),
    });
  }

  buyNow(book: Book): void {
    if (!this.ensureLoggedIn()) return;
    const alreadyInCart = this.cart
      .items()
      .some((item) => item.bookId === book.id && item.type === 'PURCHASE');
    if (alreadyInCart) {
      this.router.navigate(['/cart']);
      return;
    }
    this.addPurchase(book).subscribe({
      next: () => this.router.navigate(['/cart']),
      error: (err: unknown) => {
        if (this.errorCode(err) === 'cart_digital_already_in_cart') {
          this.router.navigate(['/cart']);
        } else {
          this.showError(err);
        }
      },
    });
  }

  isBusy(book: Book): boolean {
    return this.busyBooks().has(book.id);
  }

  coverUrl(book: Book): string | null {
    return this.brokenCovers().has(book.id) ? null : this.bookService.coverUrl(book);
  }

  onCoverError(book: Book): void {
    this.brokenCovers.update((set) => new Set(set).add(book.id));
  }

  formatOf(book: Book) {
    return FORMATS.find((f) => f.value === book.format)!;
  }

  authorsOf(book: Book): string {
    return book.authors.map((a) => `${a.firstName} ${a.lastName}`).join(', ');
  }

  euro(value: number): string {
    return value.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
  }

  stars(rating: number): string {
    const full = Math.round(rating);
    return '★'.repeat(full) + '☆'.repeat(5 - full);
  }

  private ensureLoggedIn(): boolean {
    if (this.auth.isAuthenticated()) return true;
    this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
    return false;
  }

  private addPurchase(book: Book): Observable<unknown> {
    this.busyBooks.update((set) => new Set(set).add(book.id));
    return this.cart.add(book.id, 'PURCHASE').pipe(
      finalize(() =>
        this.busyBooks.update((set) => {
          const next = new Set(set);
          next.delete(book.id);
          return next;
        }),
      ),
    );
  }

  private errorCode(err: unknown): string | null {
    return err instanceof HttpErrorResponse && typeof err.error?.code === 'string'
      ? err.error.code
      : null;
  }

  private showError(err: unknown): void {
    const message =
      err instanceof HttpErrorResponse && err.status === 0
        ? 'Impossibile contattare il server.'
        : err instanceof HttpErrorResponse && typeof err.error?.msg === 'string'
          ? err.error.msg
          : 'Operazione non riuscita, riprova.';
    this.snackBar.open(message, 'Chiudi', { duration: 5000 });
  }

  private validPrice(value: number | null): number | undefined {
    return value === null || Number.isNaN(value) || value < 0 ? undefined : value;
  }

  private fromParams(params: ParamMap): CatalogFilter {
    const num = (key: string) => {
      const raw = params.get(key);
      if (raw === null || raw === '') return undefined;
      const n = Number(raw);
      return Number.isFinite(n) ? n : undefined;
    };
    const format = params.get('format') as BookFormat | null;
    const sort = params.get('sort') as CatalogSort | null;
    return {
      q: params.get('q') || undefined,
      format: FORMATS.some((f) => f.value === format) ? format! : undefined,
      categoryId: num('categoryId'),
      genreId: num('genreId'),
      languageId: num('languageId'),
      minPrice: num('minPrice'),
      maxPrice: num('maxPrice'),
      onlyAvailable: params.get('onlyAvailable') === 'true' ? true : undefined,
      sort: SORTS.some((s) => s.value === sort) ? sort! : undefined,
      page: num('page'),
      size: PAGE_SIZES.includes(num('size') ?? -1) ? num('size') : undefined,
    };
  }

  private toParams(filter: CatalogFilter): Params {
    const params: Params = {};
    for (const [key, value] of Object.entries(filter)) {
      if (value === undefined || value === null || value === '' || value === false) continue;
      if (key === 'page' && value === 0) continue;
      if (key === 'size' && value === DEFAULT_PAGE_SIZE) continue;
      params[key] = value;
    }
    return params;
  }
}
