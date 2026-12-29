import { Component, inject, signal } from '@angular/core';
import { Book, BookFormat } from '../../shared/models/book';
import { ActivatedRoute, RouterLink,Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { BookService } from '../../core/services/book-service';
import { CartService } from '../../core/services/cart-service';
import { AuthService } from '../../core/services/auth-service';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ItemType } from '../../shared/models/cart';
import { catchError, finalize, switchMap, tap,map,of} from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BookReviews } from './book-reviews/book-reviews';
const FORMAT_LABELS: Record<BookFormat, {label:string;icon:string}> = {
  PHYSICAL: {label: 'Cartaceo', icon: 'menu_book'},
  EBOOK: {label: 'Ebook', icon:'tablet_android'},
  AUDIOBOOK: {label: 'Audiolibro', icon:'headphones'},
}
@Component({
  imports: [RouterLink, MatButtonModule, MatIconModule, MatProgressBarModule, BookReviews],
  selector: 'app-book-detail',
  styleUrl: './book-detail.css',
  templateUrl: './book-detail.html',
})
export class BookDetail {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly bookService = inject(BookService);
  private readonly cart = inject(CartService);
  private readonly auth = inject(AuthService);
  private readonly snackBar = inject(MatSnackBar);

  readonly book = signal<Book | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null> (null);
  readonly coverBroken = signal(false);
  readonly busy = signal <ItemType | null>(null);

  readonly formats = FORMAT_LABELS;
  constructor(){
    // si ricarica anche se si passa da un libro all'altro restando su questa pagina 
    this.route.paramMap
       .pipe(
        map((params) => Number(params.get('id'))),
        tap(() => {
          this.loading.set(true);
          this.error.set(null);
          this.coverBroken.set(false);
        }),
        switchMap((id) =>
            this.bookService.getById(id).pipe(
              catchError((err: unknown) =>{
                this.error.set(
                  err instanceof HttpErrorResponse && err.status === 404
                  ? 'Questo libro non esiste o non è disponibile'
                  : 'Impossibile caricare il libro, riprova',
                );
                return of(null);
              }),
            ),
          ),
          takeUntilDestroyed(),
       )
       .subscribe((book) => {
        this.book.set(book);
        this.loading.set(false);
       });
  }
  addToCart(type: ItemType): void{
    const book = this.book();
    if(!book) return ;
    if(!this.auth.isAuthenticated()){
      this.router.navigate(['/login'], {queryParams: {returnUrl: this.route.url}});
      return;
    }
    this.busy.set(type);
    this.cart
      .add(book.id, type)
      .pipe(finalize(() => this.busy.set(null)))
      .subscribe({
        next:() => {
          const text = type === 'RENTAL' ? 'Noleggio aggiunto al carrello' : 'Aggiunto al carrello';
          const ref = this.snackBar.open(`«${book.title}»: ${text}`,'vai al carrello', {
            duration: 4000,
          });
          ref.onAction().subscribe(() => this.router.navigate(['/cart']));
        },
        error: (err: unknown) => this.showError(err),
      });
    
  }

  // Ricarica silenziosamente il libro per aggiornare media voto e numero recensioni dopo modifiche.
  refreshBookSummary(): void {
    const current = this.book();
    if (!current) return;
    this.bookService
      .getById(current.id)
      .pipe(catchError(() => of(null)))
      .subscribe((updated) => {
        if (updated && this.book()?.id === updated.id) {
          this.book.set(updated);
        }
      });
  }

  coverUrl(book: Book): string | null{
    return this.coverBroken() ? null : this.bookService.coverUrl(book);
  }
  authorsOf(book: Book):string{
    return book.authors.map((a) =>  `${a.firstName} ${a.lastName}`).join(',');

  }
  euro(value: number): string{
    return value.toLocaleString('it-IT', {style: 'currency', currency:'EUR'});

  }
  date(value: string):string{
    return new Date(value).toLocaleDateString('it-IT',{
      day:'numeric',
      month:'long',
      year:'numeric',
    });
  }
  duration(minutes: number):string{
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h > 0 ? `${h} h ${m} min` : `${m} min`;
  }
  stars(rating: number): string{
    const full = Math.round(rating);
    return '★'.repeat(full) + '☆'.repeat(5 - full);
  }
  private showError(err: unknown):void{
    const message = 
       err instanceof HttpErrorResponse && err.status === 0
       ? 'Impossibile contattare il server'
       : err instanceof HttpErrorResponse && typeof err.error?.msg==='string'
         ? err.error.msg
         : 'operazione non riuscita, riprova';
    this.snackBar.open(message, 'Chiudi',{duration: 5000});
  }

}