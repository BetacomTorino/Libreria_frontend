import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../core/services/auth-service';
import { AuthorService } from '../../core/services/author-service';
import { UserService } from '../../core/services/user-service';
import { User } from '../../shared/models/auth';
import { AuthorProfile, AuthorRequest, RequestStatus } from '../../shared/models/author';
import { ChangePasswordDialog } from './change-password-dialog/change-password-dialog';
import { DeleteAccountDialog } from './delete-account-dialog/delete-account-dialog';
import { EditProfileDialog } from './edit-profile-dialog/edit-profile-dialog';

// Componente standalone: elenca direttamente in imports[] tutto ciò che usa nel template HTML.
@Component({
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatDividerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
  ],
  selector: 'app-profile',
  styleUrl: './profile.css',
  templateUrl: './profile.html',
})
export class Profile implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  // auth è pubblico perché viene letto anche nel template HTML.
  readonly auth = inject(AuthService);
  private readonly userService = inject(UserService);
  private readonly authorService = inject(AuthorService);

  // Signal reattivi di stato: lettura con this.loading(), scrittura con this.loading.set(...).
  readonly loading = signal(true);
  readonly profileError = signal<string | null>(null);
  readonly deletingAccount = signal(false);

  // Stato della sezione "Diventa autore".
  readonly authorRequests = signal<AuthorRequest[]>([]);
  readonly authors = signal<AuthorProfile[]>([]);
  readonly submittingRequest = signal(false);
  readonly requestError = signal<string | null>(null);
  readonly withdrawingId = signal<number | null>(null);

  // computed(): signal derivati in sola lettura; si aggiornano automaticamente quando cambiano le dipendenze.
  readonly user = computed(() => this.auth.currentUser());
  readonly isStandardUser = computed(() => this.user()?.role === 'USER');
  readonly hasPendingRequest = computed(() =>
    this.authorRequests().some((r) => r.status === 'PENDING'),
  );

  // Ricava le iniziali (es. "MV") per l'avatar circolare nell'intestazione del profilo.
  readonly initials = computed(() => {
    const u = this.user();
    if (!u) return '?';
    const first = u.firstName?.trim().charAt(0) ?? '';
    const last = u.lastName?.trim().charAt(0) ?? '';
    const combined = `${first}${last}`.toUpperCase();
    return combined || u.username.charAt(0).toUpperCase();
  });

  // Compone l'indirizzo leggibile su una sola riga o restituisce null se mancano i campi.
  readonly formattedAddress = computed(() => {
    const u = this.user();
    if (!u) return null;
    const cityLine = [u.zipCode, u.city, u.province ? `(${u.province})` : '']
      .filter(Boolean)
      .join(' ');
    const parts = [u.street, cityLine].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : null;
  });

  readonly requestStatusLabel: Record<RequestStatus, string> = {
    PENDING: 'In attesa',
    APPROVED: 'Approvata',
    REJECTED: 'Rifiutata',
  };

  // Form richiesta autore (nonNullable: reset() ripristina stringhe vuote invece di null).
  readonly authorRequestForm = this.fb.nonNullable.group({
    biography: ['', [Validators.required, Validators.maxLength(2000)]],
    claimedAuthorId: [null as number | null],
  });

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.profileError.set(null);

    this.userService
      .getMyProfile()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (user) => {
          this.auth.setCurrentUser(user);
          if (user.role === 'USER') {
            this.loadAuthorSection();
          }
        },
        error: () => {
          // Fallback: se GET /api/users/me fallisce ma l'utente è già in memoria, continua a mostrarlo.
          const fallback = this.auth.currentUser();
          if (fallback) {
            if (fallback.role === 'USER') {
              this.loadAuthorSection();
            }
          } else {
            this.profileError.set('Impossibile caricare il profilo.');
          }
        },
      });
  }

  // Apre la dialog EditProfileDialog passando l'utente corrente tramite "data".
  openEditDialog(): void {
    const current = this.user();
    if (!current) return;

    // Generic <EditProfileDialog, User, User>: tipo componente, tipo dati in ingresso, tipo risultato in uscita.
    const ref = this.dialog.open<EditProfileDialog, User, User>(EditProfileDialog, {
      data: current,
      maxWidth: '95vw',
      autoFocus: 'first-tabbable',
    });

    // afterClosed() emette l'utente aggiornato se l'utente ha salvato, oppure undefined se ha annullato.
    ref.afterClosed().subscribe((updated) => {
      if (!updated) return;
      this.auth.setCurrentUser(updated);
      this.snackBar.open('Profilo aggiornato con successo.', 'Chiudi', { duration: 3000 });
    });
  }

  // Apre la dialog ChangePasswordDialog; mostra lo snackbar di conferma solo se restituisce true.
  openChangePasswordDialog(): void {
    const ref = this.dialog.open<ChangePasswordDialog, undefined, boolean>(ChangePasswordDialog, {
      maxWidth: '95vw',
      autoFocus: 'first-tabbable',
    });

    ref.afterClosed().subscribe((changed) => {
      if (changed) {
        this.snackBar.open('Password aggiornata con successo.', 'Chiudi', { duration: 3000 });
      }
    });
  }

  // Apre la dialog di conferma eliminazione (avviso 15 giorni + assistenza@gmail.it).
  openDeleteDialog(): void {
    const ref = this.dialog.open<DeleteAccountDialog, undefined, boolean>(DeleteAccountDialog, {
      maxWidth: '460px',
    });

    ref.afterClosed().subscribe((confirmed) => {
      if (confirmed) {
        this.deleteAccount();
      }
    });
  }

  submitAuthorRequest(): void {
    this.requestError.set(null);
    if (this.authorRequestForm.invalid) {
      this.authorRequestForm.markAllAsTouched();
      return;
    }

    const { biography, claimedAuthorId } = this.authorRequestForm.getRawValue();
    this.submittingRequest.set(true);

    this.authorService
      .createRequest({
        biography: biography.trim(),
        claimedAuthorId: claimedAuthorId ?? undefined,
      })
      .pipe(finalize(() => this.submittingRequest.set(false)))
      .subscribe({
        next: () => {
          this.authorRequestForm.reset({ biography: '', claimedAuthorId: null });
          this.snackBar.open('Richiesta inviata! Verrà esaminata da un amministratore.', 'Chiudi', {
            duration: 4000,
          });
          this.loadMyRequests();
        },
        error: (err: unknown) => {
          this.requestError.set(this.extractMessage(err, 'Impossibile inviare la richiesta.'));
        },
      });
  }

  withdrawRequest(req: AuthorRequest): void {
    this.withdrawingId.set(req.id);
    this.authorService
      .withdrawRequest(req.id)
      .pipe(finalize(() => this.withdrawingId.set(null)))
      .subscribe({
        next: () => {
          this.snackBar.open('Richiesta ritirata.', 'Chiudi', { duration: 3000 });
          this.loadMyRequests();
        },
        error: (err: unknown) => {
          this.requestError.set(this.extractMessage(err, 'Impossibile ritirare la richiesta.'));
        },
      });
  }

  private deleteAccount(): void {
    this.deletingAccount.set(true);
    this.userService
      .deactivateMyAccount()
      .pipe(finalize(() => this.deletingAccount.set(false)))
      .subscribe({
        next: () => {
          this.auth.clearSession();
          this.snackBar.open(
            'Account eliminato. Hai 15 giorni per recuperarlo contattando assistenza@gmail.it.',
            'Chiudi',
            { duration: 7000 },
          );
          void this.router.navigate(['/']);
        },
        error: (err: unknown) => {
          this.snackBar.open(
            this.extractMessage(err, 'Impossibile eliminare l’account.'),
            'Chiudi',
            { duration: 5000 },
          );
        },
      });
  }

  private loadAuthorSection(): void {
    this.loadMyRequests();
    this.authorService
      .list()
      .pipe(catchError(() => of([])))
      .subscribe((list) => this.authors.set(list.filter((a) => !a.hasAccount)));
  }

  private loadMyRequests(): void {
    this.authorService
      .listMyRequests()
      .pipe(catchError(() => of([])))
      .subscribe((list) => this.authorRequests.set(list));
  }

  private extractMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 0) return 'Impossibile contattare il server.';
      if (typeof err.error?.msg === 'string' && err.error.msg.trim()) {
        return err.error.msg;
      }
      if (typeof err.error?.code === 'string') {
        const parsed = this.auth.parseAuthError(err);
        if (parsed.message) return parsed.message;
      }
    }
    return fallback;
  }
}