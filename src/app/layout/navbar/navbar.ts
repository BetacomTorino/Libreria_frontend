import {
  Component,
  ElementRef,
  HostListener,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { BookService } from '../../core/services/book-service';
import { CART_TYPE_LABELS, CartService } from '../../core/services/cart-service';
import { BookCover } from '../../shared/components/book-cover/book-cover';
import type { CatalogBook } from '../../shared/models/shelf.model';
import { formatEuro } from '../../shared/utils/book-cover.util';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, RouterLinkActive, BookCover],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
})
export class Navbar {
  readonly bookService = inject(BookService);
  readonly cartService = inject(CartService);
  private readonly router = inject(Router);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly cartDialogRef = viewChild<ElementRef<HTMLDialogElement>>('cartDialog');
  private readonly previewDialogRef = viewChild<ElementRef<HTMLDialogElement>>('previewDialog');
  private readonly searchWrapRef = viewChild<ElementRef<HTMLElement>>('searchWrap');
  private readonly mobileMenuRef = viewChild<ElementRef<HTMLDetailsElement>>('mobileMenu');

  readonly searchQuery = signal<string>('');
  readonly suggestionsOpen = signal<boolean>(false);

  readonly suggestions = computed(() => this.bookService.getSuggestions(this.searchQuery()));
  readonly hasSuggestions = computed(() => {
    const s = this.suggestions();
    return s.genres.length > 0 || s.authors.length > 0 || s.books.length > 0;
  });

  readonly formatEuro = formatEuro;
  readonly typeLabels = CART_TYPE_LABELS;

  constructor() {
    effect(() => {
      const open = this.cartService.drawerOpen();
      const dialog = this.cartDialogRef()?.nativeElement;
      if (!this.isBrowser || !dialog) {
        return;
      }
      if (open && !dialog.open) {
        dialog.showModal();
      } else if (!open && dialog.open) {
        dialog.close();
      }
    });

    effect(() => {
      const book = this.bookService.previewBook();
      const dialog = this.previewDialogRef()?.nativeElement;
      if (!this.isBrowser || !dialog) {
        return;
      }
      if (book && !dialog.open) {
        dialog.showModal();
      } else if (!book && dialog.open) {
        dialog.close();
      }
    });
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchQuery.set(value);
    this.suggestionsOpen.set(value.trim().length > 0);
  }

  onSearchFocus(): void {
    if (this.searchQuery().trim().length > 0) {
      this.suggestionsOpen.set(true);
    }
  }

  onSearchSubmit(event: Event): void {
    event.preventDefault();
    const q = this.searchQuery().trim();
    this.suggestionsOpen.set(false);
    this.router.navigate(['/books'], { queryParams: q ? { q } : {} });
  }

  pickGenreSuggestion(genreName: string): void {
    this.suggestionsOpen.set(false);
    this.searchQuery.set('');
    this.bookService.selectGenreByName(genreName);
    this.router.navigate(['/'], { fragment: 'libri' });
  }

  pickAuthorSuggestion(authorName: string): void {
    this.suggestionsOpen.set(false);
    this.searchQuery.set(authorName);
    this.router.navigate(['/books'], { queryParams: { q: authorName } });
  }

  pickBookSuggestion(book: CatalogBook): void {
    this.suggestionsOpen.set(false);
    this.bookService.openPreview(book);
  }

  closeMobileMenu(): void {
    const details = this.mobileMenuRef()?.nativeElement;
    if (details) {
      details.open = false;
    }
  }

  onAccountClick(): void {
    this.cartService.showToast("Area accesso: pronta per il collegamento al login dell'utente");
  }

  onCartDialogClick(event: MouseEvent): void {
    const dialog = this.cartDialogRef()?.nativeElement;
    if (dialog && event.target === dialog) {
      this.cartService.closeDrawer();
    }
  }

  onPreviewDialogClick(event: MouseEvent): void {
    const dialog = this.previewDialogRef()?.nativeElement;
    if (dialog && event.target === dialog) {
      this.bookService.closePreview();
    }
  }

  formatDuration(minutes: number): string {
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  }

  getPaletteForBook(book: CatalogBook): string[] {
    return this.bookService.genres[book.genreIndex]?.palette ?? ['#7a2f1c', '#e0b060', '#4a3524'];
  }

  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointerDown(event: PointerEvent): void {
    const target = event.target as Node | null;
    if (!target) {
      return;
    }
    const searchEl = this.searchWrapRef()?.nativeElement;
    if (searchEl && !searchEl.contains(target)) {
      this.suggestionsOpen.set(false);
    }
    const menuEl = this.mobileMenuRef()?.nativeElement;
    if (menuEl?.open && !menuEl.contains(target)) {
      menuEl.open = false;
    }
  }
}