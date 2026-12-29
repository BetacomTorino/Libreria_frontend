import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AuthService } from '../../../core/services/auth-service';
import { AuthorService } from '../../../core/services/author-service';
import { LibraryService } from '../../../core/services/library-service';
import { ReviewService } from '../../../core/services/review-service';
import { Author } from '../../../shared/models/book';
import { Review, ReviewMessage } from '../../../shared/models/review';
import { errorMessage } from '../../../shared/utils/error-message';

// Dimensione pagina per il caricamento progressivo delle recensioni.
const PAGE_SIZE = 10;
const MAX_TEXT_LENGTH = 2000;

// Componente dedicato alla sezione recensioni e relativi thread di messaggi dentro book-detail.
@Component({
  imports: [
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
  ],
  selector: 'app-book-reviews',
  styleUrl: './book-reviews.css',
  templateUrl: './book-reviews.html',
})
export class BookReviews {
  private readonly reviewService = inject(ReviewService);
  private readonly auth = inject(AuthService);
  private readonly authorService = inject(AuthorService);
  private readonly libraryService = inject(LibraryService);
  private readonly snackBar = inject(MatSnackBar);

  // Input dal componente padre BookDetail.
  readonly bookId = input.required<number>();
  readonly bookAuthors = input<Author[]>([]);

  // Notifica al padre di aggiornare media voto e conteggio recensioni del libro.
  readonly reviewsChanged = output<void>();

  readonly starOptions = [1, 2, 3, 4, 5] as const;
  readonly maxTextLength = MAX_TEXT_LENGTH;

  // Stato pubblico delle recensioni e paginazione.
  readonly reviews = signal<Review[]>([]);
  readonly loadingReviews = signal(true);
  readonly loadingMore = signal(false);
  readonly reviewsError = signal<string | null>(null);
  readonly currentPage = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly hasMore = computed(() => this.currentPage() + 1 < this.totalPages());

  // Stato utente rispetto al libro corrente (calcolato lato client solo per la UX; il backend fa sempre il controllo definitivo).
  readonly currentUser = this.auth.currentUser;
  readonly isAuthenticated = this.auth.isAuthenticated;
  readonly isAdmin = this.auth.isAdmin;
  readonly ownsBook = signal(false);
  readonly myAuthorId = signal<number | null>(null);
  readonly myReview = signal<Review | null>(null);
  readonly isBookAuthor = computed(() => {
    const authorId = this.myAuthorId();
    if (authorId === null) return false;
    return this.bookAuthors().some((a) => a.id === authorId);
  });
  readonly canWriteReview = computed(
    () =>
      this.isAuthenticated() &&
      this.ownsBook() &&
      !this.isBookAuthor() &&
      this.myReview() === null,
  );

  // Stato form creazione nuova recensione.
  readonly newRating = signal(5);
  readonly newText = signal('');
  readonly submittingReview = signal(false);

  // Stato modifica / eliminazione inline recensione.
  readonly editingReviewId = signal<number | null>(null);
  readonly editingReviewRating = signal(5);
  readonly editingReviewText = signal('');
  readonly savingReview = signal(false);
  readonly confirmingDeleteReviewId = signal<number | null>(null);
  readonly deletingReviewId = signal<number | null>(null);

  // Stato thread messaggi indicizzato per reviewId.
  readonly expandedThreads = signal<Record<number, boolean>>({});
  readonly messagesByReview = signal<Record<number, ReviewMessage[]>>({});
  readonly loadingMessages = signal<Record<number, boolean>>({});
  readonly messageErrors = signal<Record<number, string>>({});
  readonly messageDrafts = signal<Record<number, string>>({});
  readonly sendingMessageFor = signal<number | null>(null);

  // Stato modifica / eliminazione inline messaggi.
  readonly editingMessageId = signal<number | null>(null);
  readonly editingMessageText = signal('');
  readonly savingMessage = signal(false);
  readonly confirmingDeleteMessageId = signal<number | null>(null);
  readonly deletingMessageId = signal<number | null>(null);

  constructor() {
    // Quando cambia il libro (es. navigando da un book-detail a un altro), azzera lo stato e ricarica le recensioni.
    effect(() => {
      const id = this.bookId();
      untracked(() => {
        this.resetState();
        this.loadReviews(id, 0, false);
      });
    });

    // Quando cambia lo stato di autenticazione o il libro (incluso il ripristino sessione), aggiorna i permessi UI.
    effect(() => {
      const id = this.bookId();
      const userId = this.auth.currentUser()?.id ?? null;
      const isAuthorRole = this.auth.isAuthor();
      untracked(() => {
        if (userId === null) {
          this.ownsBook.set(false);
          this.myAuthorId.set(null);
          this.myReview.set(null);
          return;
        }
        this.loadUserContext(id, isAuthorRole);
      });
    });
  }

  /* ===================== RECENSIONI: CARICAMENTO ===================== */

  loadMore(): void {
    if (this.loadingMore() || !this.hasMore()) return;
    this.loadReviews(this.bookId(), this.currentPage() + 1, true);
  }

  private loadReviews(bookId: number, page: number, append: boolean): void {
    if (append) {
      this.loadingMore.set(true);
    } else {
      this.loadingReviews.set(true);
      this.reviewsError.set(null);
    }

    this.reviewService
      .listByBook(bookId, page, PAGE_SIZE)
      .pipe(
        finalize(() => {
          this.loadingReviews.set(false);
          this.loadingMore.set(false);
        }),
      )
      .subscribe({
        next: (res) => {
          this.reviews.update((prev) => (append ? [...prev, ...res.content] : res.content));
          this.currentPage.set(res.page.number);
          this.totalPages.set(res.page.totalPages);
          this.totalElements.set(res.page.totalElements);
        },
        error: () => {
          this.reviewsError.set('Impossibile caricare le recensioni. Riprova.');
        },
      });
  }

  // Carica libreria, recensioni personali ed eventuale scheda autore per adattare la UI alle regole del backend.
  private loadUserContext(bookId: number, isAuthorRole: boolean): void {
    forkJoin({
      library: this.libraryService.getMyLibrary().pipe(catchError(() => of([]))),
      myReviews: this.reviewService.listMine().pipe(catchError(() => of([]))),
      authorProfile: isAuthorRole
        ? this.authorService.getMyProfile().pipe(catchError(() => of(null)))
        : of(null),
    }).subscribe(({ library, myReviews, authorProfile }) => {
      // Evita di applicare risultati vecchi se l'utente ha cambiato libro nel frattempo.
      if (this.bookId() !== bookId) return;
      this.ownsBook.set(library.some((item) => item.bookId === bookId));
      this.myReview.set(myReviews.find((r) => r.bookId === bookId) ?? null);
      this.myAuthorId.set(authorProfile?.id ?? null);
    });
  }

  /* ===================== RECENSIONI: CRUD ===================== */

  submitNewReview(): void {
    const text = this.newText().trim();
    if (!text) {
      this.snackBar.open('Inserisci il testo della recensione.', 'Chiudi', { duration: 4000 });
      return;
    }

    this.submittingReview.set(true);
    this.reviewService
      .create(this.bookId(), { rating: this.newRating(), text })
      .pipe(finalize(() => this.submittingReview.set(false)))
      .subscribe({
        next: (created) => {
          this.myReview.set(created);
          this.reviews.update((list) => [created, ...list]);
          this.totalElements.update((n) => n + 1);
          this.newRating.set(5);
          this.newText.set('');
          this.reviewsChanged.emit();
          this.snackBar.open('Recensione pubblicata.', 'Chiudi', { duration: 3000 });
        },
        error: (err: unknown) => this.showError(err),
      });
  }

  startEditReview(review: Review): void {
    this.confirmingDeleteReviewId.set(null);
    this.editingReviewId.set(review.id);
    this.editingReviewRating.set(review.rating);
    this.editingReviewText.set(review.text);
  }

  cancelEditReview(): void {
    this.editingReviewId.set(null);
    this.editingReviewText.set('');
  }

  saveReview(review: Review): void {
    const text = this.editingReviewText().trim();
    if (!text) {
      this.snackBar.open('Il testo della recensione non può essere vuoto.', 'Chiudi', {
        duration: 4000,
      });
      return;
    }

    this.savingReview.set(true);
    this.reviewService
      .update({ id: review.id, rating: this.editingReviewRating(), text })
      .pipe(finalize(() => this.savingReview.set(false)))
      .subscribe({
        next: (updated) => {
          this.reviews.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));
          if (this.myReview()?.id === updated.id) {
            this.myReview.set(updated);
          }
          this.editingReviewId.set(null);
          this.reviewsChanged.emit();
          this.snackBar.open('Recensione aggiornata.', 'Chiudi', { duration: 3000 });
        },
        error: (err: unknown) => this.showError(err),
      });
  }

  deleteReview(review: Review): void {
    const isOwner = this.isReviewOwner(review);
    const request$ = isOwner
      ? this.reviewService.deleteMine(review.id)
      : this.reviewService.deleteAsAdmin(review.id);

    this.deletingReviewId.set(review.id);
    request$
      .pipe(finalize(() => this.deletingReviewId.set(null)))
      .subscribe({
        next: () => {
          this.reviews.update((list) => list.filter((r) => r.id !== review.id));
          if (this.myReview()?.id === review.id) {
            this.myReview.set(null);
          }
          this.totalElements.update((n) => Math.max(0, n - 1));
          this.confirmingDeleteReviewId.set(null);
          this.reviewsChanged.emit();
          this.snackBar.open('Recensione eliminata.', 'Chiudi', { duration: 3000 });
        },
        error: (err: unknown) => this.showError(err),
      });
  }

  /* ===================== MESSAGGI: THREAD E CRUD ===================== */

  toggleThread(reviewId: number): void {
    const nextOpen = !this.expandedThreads()[reviewId];
    this.expandedThreads.update((state) => ({ ...state, [reviewId]: nextOpen }));

    // Carica i messaggi dal server solo la prima volta che si apre la conversazione.
    if (nextOpen && !this.messagesByReview()[reviewId]) {
      this.loadMessages(reviewId);
    }
  }

  private loadMessages(reviewId: number): void {
    this.loadingMessages.update((s) => ({ ...s, [reviewId]: true }));
    this.messageErrors.update((s) => {
      const copy = { ...s };
      delete copy[reviewId];
      return copy;
    });

    this.reviewService
      .listMessages(reviewId)
      .pipe(finalize(() => this.loadingMessages.update((s) => ({ ...s, [reviewId]: false }))))
      .subscribe({
        next: (messages) => {
          this.messagesByReview.update((s) => ({ ...s, [reviewId]: messages }));
        },
        error: () => {
          this.messageErrors.update((s) => ({
            ...s,
            [reviewId]: 'Impossibile caricare la conversazione. Riprova.',
          }));
        },
      });
  }

  updateMessageDraft(reviewId: number, value: string): void {
    this.messageDrafts.update((s) => ({ ...s, [reviewId]: value }));
  }

  sendMessage(reviewId: number): void {
    const text = (this.messageDrafts()[reviewId] ?? '').trim();
    if (!text) {
      this.snackBar.open('Scrivi un messaggio prima di inviare.', 'Chiudi', { duration: 3000 });
      return;
    }

    this.sendingMessageFor.set(reviewId);
    this.reviewService
      .createMessage(reviewId, { text })
      .pipe(finalize(() => this.sendingMessageFor.set(null)))
      .subscribe({
        next: (created) => {
          this.messagesByReview.update((s) => ({
            ...s,
            [reviewId]: [...(s[reviewId] ?? []), created],
          }));
          this.messageDrafts.update((s) => ({ ...s, [reviewId]: '' }));
          this.snackBar.open('Messaggio inviato.', 'Chiudi', { duration: 3000 });
        },
        error: (err: unknown) => this.showError(err),
      });
  }

  startEditMessage(message: ReviewMessage): void {
    this.confirmingDeleteMessageId.set(null);
    this.editingMessageId.set(message.id);
    this.editingMessageText.set(message.text);
  }

  cancelEditMessage(): void {
    this.editingMessageId.set(null);
    this.editingMessageText.set('');
  }

  saveMessage(reviewId: number, message: ReviewMessage): void {
    const text = this.editingMessageText().trim();
    if (!text) {
      this.snackBar.open('Il testo del messaggio non può essere vuoto.', 'Chiudi', {
        duration: 3000,
      });
      return;
    }

    this.savingMessage.set(true);
    this.reviewService
      .updateMessage({ id: message.id, text })
      .pipe(finalize(() => this.savingMessage.set(false)))
      .subscribe({
        next: (updated) => {
          this.messagesByReview.update((s) => ({
            ...s,
            [reviewId]: (s[reviewId] ?? []).map((m) => (m.id === updated.id ? updated : m)),
          }));
          this.editingMessageId.set(null);
          this.snackBar.open('Messaggio modificato.', 'Chiudi', { duration: 3000 });
        },
        error: (err: unknown) => this.showError(err),
      });
  }

  deleteMessageAsAdmin(reviewId: number, message: ReviewMessage): void {
    this.deletingMessageId.set(message.id);
    this.reviewService
      .deleteMessageAsAdmin(message.id)
      .pipe(finalize(() => this.deletingMessageId.set(null)))
      .subscribe({
        next: () => {
          this.messagesByReview.update((s) => ({
            ...s,
            [reviewId]: (s[reviewId] ?? []).filter((m) => m.id !== message.id),
          }));
          this.confirmingDeleteMessageId.set(null);
          this.snackBar.open('Messaggio eliminato.', 'Chiudi', { duration: 3000 });
        },
        error: (err: unknown) => this.showError(err),
      });
  }

  /* ===================== PERMESSI UI E HELPER ===================== */

  isReviewOwner(review: Review): boolean {
    return this.currentUser()?.id === review.userId;
  }

  canDeleteReview(review: Review): boolean {
    return this.isReviewOwner(review) || this.isAdmin();
  }

  // True se l'utente può inviare il prossimo messaggio rispettando "primo messaggio dell'autore" e alternanza.
  canPostMessage(review: Review): boolean {
    const userId = this.currentUser()?.id;
    if (userId == null) return false;

    const isReviewer = userId === review.userId;
    const isAuthor = this.isBookAuthor();
    if (!isReviewer && !isAuthor) return false;

    const messages = this.messagesByReview()[review.id];
    if (!messages) return false;

    if (messages.length === 0) {
      return isAuthor;
    }

    const last = messages[messages.length - 1];
    return isReviewer ? !last.fromReviewer : last.fromReviewer;
  }

  // Messaggio informativo quando recensore o autore non possono ancora scrivere.
  turnHint(review: Review): string | null {
    const userId = this.currentUser()?.id;
    if (userId == null) return null;

    const isReviewer = userId === review.userId;
    const isAuthor = this.isBookAuthor();
    if (!isReviewer && !isAuthor) return null;

    const messages = this.messagesByReview()[review.id];
    if (!messages) return null;

    if (messages.length === 0) {
      return isAuthor
        ? null
        : "Solo l'autore del libro può iniziare la conversazione rispondendo alla recensione.";
    }

    const last = messages[messages.length - 1];
    const isMyTurn = isReviewer ? !last.fromReviewer : last.fromReviewer;
    if (isMyTurn) return null;

    return isReviewer
      ? "In attesa della risposta dell'autore."
      : 'In attesa della risposta del recensore.';
  }

  // Si può modificare solo il proprio messaggio e solo se è l'ultimo della conversazione.
  canEditMessage(reviewId: number, message: ReviewMessage): boolean {
    const userId = this.currentUser()?.id;
    if (userId == null || message.senderId !== userId) return false;
    const messages = this.messagesByReview()[reviewId] ?? [];
    return messages.length > 0 && messages[messages.length - 1].id === message.id;
  }

  stars(rating: number): string {
    const full = Math.round(rating);
    return '★'.repeat(full) + '☆'.repeat(5 - full);
  }

  formatDateTime(value: string): string {
    return new Date(value).toLocaleString('it-IT', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private resetState(): void {
    this.reviews.set([]);
    this.currentPage.set(0);
    this.totalPages.set(0);
    this.totalElements.set(0);
    this.reviewsError.set(null);
    this.editingReviewId.set(null);
    this.confirmingDeleteReviewId.set(null);
    this.expandedThreads.set({});
    this.messagesByReview.set({});
    this.loadingMessages.set({});
    this.messageErrors.set({});
    this.messageDrafts.set({});
    this.editingMessageId.set(null);
    this.confirmingDeleteMessageId.set(null);
  }

  private showError(err: unknown): void {
    this.snackBar.open(errorMessage(err), 'Chiudi', { duration: 5000 });
  }
}