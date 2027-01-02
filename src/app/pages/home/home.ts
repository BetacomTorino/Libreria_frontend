import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../core/services/auth-service';
import { BookService } from '../../core/services/book-service';
import { LookupService } from '../../core/services/lookup-service';
import { AuthorLinks } from '../../shared/components/author-links/author-links';
import { Book, BookFormat } from '../../shared/models/book';

// Configurazione tipizzata delle card dedicate ai formati disponibili nel catalogo.
interface FormatCard {
  value: BookFormat;
  title: string;
  description: string;
  icon: string;
}

// Configurazione dei riquadri informativi "Come funziona".
interface HighlightItem {
  icon: string;
  title: string;
  description: string;
}

@Component({
  imports: [
    CurrencyPipe,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    AuthorLinks,
  ],
  selector: 'app-home',
  styleUrl: './home.css',
  templateUrl: './home.html',
})
export class Home implements OnInit {
  private readonly bookService = inject(BookService);
  private readonly lookup = inject(LookupService);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);

  // Query della barra di ricerca rapida nell'hero.
  readonly searchQuery = signal('');

  // Stato reattivo per le ultime uscite mostrate in vetrina.
  readonly latestBooks = signal<Book[]>([]);
  readonly loadingBooks = signal(true);
  readonly booksError = signal(false);

  // Prime 3 copertine usate per la composizione visiva nella parte destra dell'hero.
  readonly featuredCovers = computed(() =>
    this.latestBooks()
      .filter((book) => Boolean(book.coverPath))
      .slice(0, 3),
  );

  // Elenco categorie in cache tramite LookupService; toSignal gestisce in automatico la subscription.
  readonly categories = toSignal(this.lookup.categories().pipe(catchError(() => of([]))), {
    initialValue: [],
  });

  // Etichette italiane usate nei badge formato delle card libro.
  readonly formatLabel: Record<BookFormat, string> = {
    PHYSICAL: 'Cartaceo',
    EBOOK: 'Ebook',
    AUDIOBOOK: 'Audiolibro',
  };

  readonly formatCards: FormatCard[] = [
    {
      value: 'PHYSICAL',
      title: 'Libri cartacei',
      description: 'Acquista o noleggia le tue edizioni preferite su carta.',
      icon: 'menu_book',
    },
    {
      value: 'EBOOK',
      title: 'Ebook',
      description: 'Leggi subito dal tuo dispositivo, ovunque ti trovi.',
      icon: 'tablet_android',
    },
    {
      value: 'AUDIOBOOK',
      title: 'Audiolibri',
      description: 'Ascolta storie e saggi in formato MP3 quando vuoi.',
      icon: 'headphones',
    },
  ];

  readonly highlights: HighlightItem[] = [
    {
      icon: 'shopping_bag',
      title: 'Acquista',
      description: 'Scegli tra cartaceo e digitale e aggiungi i titoli alla tua collezione.',
    },
    {
      icon: 'event_repeat',
      title: 'Noleggia',
      description: 'Ottieni il libro per un periodo limitato a un prezzo ridotto.',
    },
    {
      icon: 'local_library',
      title: 'Leggi e ascolta',
      description: 'Accedi a ebook e audiolibri direttamente dalla tua libreria personale.',
    },
  ];

  // Carica i 4 libri più recenti all'inizializzazione della pagina.
  ngOnInit(): void {
    this.bookService
      .search({ sort: 'NEWEST', size: 4 })
      .pipe(finalize(() => this.loadingBooks.set(false)))
      .subscribe({
        next: (page) => this.latestBooks.set(page.content),
        error: () => this.booksError.set(true),
      });
  }

  // Reindirizza al catalogo passando la query di ricerca solo se non è vuota.
  onSearch(): void {
    const q = this.searchQuery().trim();
    this.router.navigate(['/books'], {
      queryParams: q ? { q } : undefined,
    });
  }

  // Delega al service la costruzione dell'URL assoluto della copertina.
  coverUrl(book: Book): string | null {
    return this.bookService.coverUrl(book);
  }
}