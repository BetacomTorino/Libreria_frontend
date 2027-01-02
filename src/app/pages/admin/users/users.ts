import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { Observable, finalize } from 'rxjs';
import { AdminUserService } from '../../../core/services/admin-user-service';
import { AuthService } from '../../../core/services/auth-service';
import {
  ConfirmDialog,
  ConfirmDialogData,
} from '../../../shared/components/confirm-dialog/confirm-dialog';
import { User, UserRole, UserStatus } from '../../../shared/models/auth';
import { errorMessage } from '../../../shared/utils/error-message';

// stesso valore di user.restore-days nel backend
const RESTORE_DAYS = 15;
const DAY_MS = 24 * 60 * 60 * 1000;

@Component({
  imports: [
    DatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
  ],
  selector: 'app-users',
  styleUrl: './users.css',
  templateUrl: './users.html',
})
export class Users implements OnInit {
  private readonly userService = inject(AdminUserService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly columns = ['user', 'role', 'status', 'createdAt', 'actions'];
  readonly roleLabel: Record<string, string> = {
    USER: 'Utente',
    AUTHOR: 'Autore',
    ADMIN: 'Admin',
  };
  readonly statusLabel: Record<string, string> = {
    ACTIVE: 'Attivo',
    DISABLED: 'Disabilitato',
    DELETED: 'Eliminato',
  };

  readonly users = signal<User[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly busyId = signal<number | null>(null);

  readonly search = signal('');
  readonly role = signal<UserRole | 'ALL'>('ALL');
  readonly status = signal<UserStatus | 'ALL'>('ALL');

  // si ricalcola da solo quando cambiano la lista, la ricerca o i filtri
  readonly filtered = computed(() => {
    const text = this.search().trim().toLowerCase();
    return this.users().filter(
      (u) =>
        (this.role() === 'ALL' || u.role === this.role()) &&
        (this.status() === 'ALL' || u.status === this.status()) &&
        `${u.username} ${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(text),
    );
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.userService
      .list()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (list) => this.users.set(list),
        error: (err: unknown) =>
          this.error.set(errorMessage(err, 'Impossibile caricare gli utenti.')),
      });
  }

  // il backend non permette a un admin di modificare se stesso
  isMe(user: User): boolean {
    return user.id === this.auth.currentUser()?.id;
  }

  // giorni rimasti per il recupero; 0 se non si può più recuperare
  daysLeft(user: User): number {
    if (!user.deletedAt) return 0; // account già anonimizzato
    const limit = new Date(user.deletedAt).getTime() + RESTORE_DAYS * DAY_MS;
    return Math.max(0, Math.ceil((limit - Date.now()) / DAY_MS));
  }

  hasActions(user: User): boolean {
    return !this.isMe(user) && (user.status !== 'DELETED' || this.daysLeft(user) > 0);
  }

  enable(user: User): void {
    this.changeStatus(user, 'ACTIVE', `${user.username} è di nuovo attivo.`);
  }

  disable(user: User): void {
    this.confirm(
      {
        title: `Disabilitare ${user.username}?`,
        text: 'Potrà vedere solo il catalogo e il suo profilo, finché non lo riabiliti.',
        action: 'Disabilita',
      },
      () => this.changeStatus(user, 'DISABLED', `${user.username} è stato disabilitato.`),
    );
  }

  remove(user: User): void {
    this.confirm(
      {
        title: `Eliminare ${user.username}?`,
        text: `Non potrà più accedere e il suo carrello verrà svuotato. Potrai ripristinare l'account entro ${RESTORE_DAYS} giorni, poi i suoi dati saranno anonimizzati.`,
        action: 'Elimina',
      },
      () => this.changeStatus(user, 'DELETED', `${user.username} è stato eliminato.`),
    );
  }

  makeAdmin(user: User): void {
    this.confirm(
      {
        title: `Rendere admin ${user.username}?`,
        text:
          user.role === 'AUTHOR'
            ? "Avrà accesso a tutta l'area admin, ma non sarà più un autore."
            : "Avrà accesso a tutta l'area admin.",
        action: 'Rendi admin',
      },
      () => this.changeRole(user, 'ADMIN', `${user.username} ora è un admin.`),
    );
  }

  // AUTHOR non si assegna da qui: serve una scheda autore, creata approvando la richiesta
  makeUser(user: User): void {
    const label = this.roleLabel[user.role].toLowerCase();
    this.confirm(
      {
        title: `Togliere il ruolo ${label} a ${user.username}?`,
        text: 'Tornerà un utente normale.',
        action: 'Togli il ruolo',
      },
      () => this.changeRole(user, 'USER', `${user.username} ora è un utente normale.`),
    );
  }

  private confirm(data: ConfirmDialogData, onConfirm: () => void): void {
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, { data, width: '460px' })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) onConfirm();
      });
  }

  private changeStatus(user: User, status: UserStatus, message: string): void {
    this.run(user, this.userService.updateStatus(user.id, status), message);
  }

  private changeRole(user: User, role: UserRole, message: string): void {
    this.run(user, this.userService.updateRole(user.id, role), message);
  }

  private run(user: User, action: Observable<User>, message: string): void {
    this.busyId.set(user.id);
    action.pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: (updated) => {
        // il backend restituisce l'utente aggiornato: si sostituisce solo la sua riga
        this.users.update((list) => list.map((u) => (u.id === updated.id ? updated : u)));
        this.snackBar.open(message, 'Chiudi', { duration: 4000 });
      },
      error: (err: unknown) => this.snackBar.open(errorMessage(err), 'Chiudi', { duration: 4000 }),
    });
  }
}