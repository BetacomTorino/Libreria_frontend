import { Component, ElementRef, PLATFORM_ID, effect, inject, viewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { BookService } from '../../core/services/book-service';
import { CartService } from '../../core/services/cart-service';
import { BookCover } from '../../shared/components/book-cover/book-cover';
import type { CatalogBook, ShelfCase } from '../../shared/models/shelf.model';
import { formatEuro } from '../../shared/utils/book-cover.util';
import { Sala3d } from './sala-3d/sala-3d';

@Component({
  selector: 'app-home',
  imports: [Sala3d, BookCover],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  readonly bookService = inject(BookService);
  readonly cartService = inject(CartService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly booksGridRef = viewChild<ElementRef<HTMLElement>>('booksGrid');

  readonly formatEuro = formatEuro;

  constructor() {
    // Riporta il carosello all'inizio quando cambia genere
    effect(() => {
      this.bookService.selectedGenreIndex();
      const grid = this.booksGridRef()?.nativeElement;
      if (this.isBrowser && grid) {
        grid.scrollLeft = 0;
      }
    });
  }

  onGenreSelectChange(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    this.bookService.selectGenre(value);
  }

  slideCarousel(direction: number): void {
    if (!this.isBrowser) {
      return;
    }
    const grid = this.booksGridRef()?.nativeElement;
    const firstCard = grid?.firstElementChild as HTMLElement | null;
    if (!grid || !firstCard) {
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    grid.scrollBy({
      left: direction * (firstCard.offsetWidth + 24) * 2,
      behavior: reduced ? 'auto' : 'smooth',
    });
  }

  onGridKeydown(event: KeyboardEvent): void {
    const grid = this.booksGridRef()?.nativeElement;
    if (event.target === grid && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      this.slideCarousel(event.key === 'ArrowLeft' ? -0.5 : 0.5);
    }
  }

  getShelfGenreNames(shelf: ShelfCase): string {
    return shelf.genres.map((g) => g.name).join(', ');
  }

  /** Restituisce 3 libri rappresentativi (uno per genere) per l'anteprima dello scaffale */
  getShelfTriBooks(shelf: ShelfCase): Array<{ book: CatalogBook; palette: string[] }> {
    return [2, 1, 0].map((genreOffset) => {
      const genre = shelf.genres[genreOffset];
      const book = genre.books[genreOffset ? 1 : 0];
      return { book, palette: genre.palette };
    });
  }

  goToShelfFromCard(shelfIndex: number): void {
    this.bookService.selectShelf(shelfIndex, true, false);
    this.scrollToSection('home');
  }

  scrollToSection(sectionId: string): void {
    if (!this.isBrowser) {
      return;
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
  }
}