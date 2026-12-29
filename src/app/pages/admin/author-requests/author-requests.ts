import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { Observable, finalize } from 'rxjs';
import { AdminAuthorRequestService } from '../../../core/services/admin-author-request-service';
import { AuthorRequest, RequestStatus } from '../../../shared/models/author';
import { errorMessage } from '../../../shared/utils/error-message';
import { RejectDialog, RejectDialogData } from '../book-approval/reject-dialog/reject-dialog';

@Component({
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatIconModule,
    MatProgressBarModule,
  ],
  selector: 'app-author-requests',
  styleUrl: './author-requests.css',
  templateUrl: './author-requests.html',
})
export class AuthorRequests implements OnInit {
  private readonly requestService = inject(AdminAuthorRequestService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly filters: { value: RequestStatus; label: string }[] = [
    { value: 'PENDING', label: 'In attesa' },
    { value: 'APPROVED', label: 'Approvate' },
    { value: 'REJECTED', label: 'Rifiutate' },
  ];

  readonly status = signal<RequestStatus>('PENDING');
  readonly requests = signal<AuthorRequest[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly busyId = signal<number | null>(null);

  ngOnInit(): void {
    this.load('PENDING');
  }

  load(status: RequestStatus): void {
    this.status.set(status);
    this.requests.set([]);
    this.loading.set(true);
    this.error.set(null);
    this.requestService
      .list(status)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (list) => this.requests.set(list),
        error: (err: unknown) =>
          this.error.set(errorMessage(err, 'Impossibile caricare le richieste.')),
      });
  }

  approve(req: AuthorRequest): void {
    this.run(req, this.requestService.approve(req.id), `${req.username} ora è un autore.`);
  }

  reject(req: AuthorRequest): void {
    this.dialog
      .open<RejectDialog, RejectDialogData, string>(RejectDialog, {
        data: {
          title: `Rifiuta la richiesta di ${req.username}`,
          hint: "L'utente leggerà il motivo nel suo profilo e potrà inviare una nuova richiesta.",
        },
        width: '480px',
      })
      .afterClosed()
      .subscribe((reason) => {
        if (reason) {
          this.run(
            req,
            this.requestService.reject(req.id, reason),
            `Richiesta di ${req.username} rifiutata.`,
          );
        }
      });
  }

  private run(req: AuthorRequest, action: Observable<AuthorRequest>, message: string): void {
    this.busyId.set(req.id);
    action.pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => {
        this.snackBar.open(message, 'Chiudi', { duration: 4000 });
        this.load(this.status());
      },
      error: (err: unknown) => this.snackBar.open(errorMessage(err), 'Chiudi', { duration: 4000 }),
    });
  }
}