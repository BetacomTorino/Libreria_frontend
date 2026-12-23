import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/services/auth-service';
import { UserService } from '../../../core/services/user-service';

// Regex allineata a UserPasswordReq nel backend: almeno 8 caratteri senza spazi (\S),
// con minuscola, maiuscola, cifra e simbolo speciale.
const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s])\S{8,72}$/;

// Dialog modale Angular Material per cambiare la password dell'utente loggato.
// Restituisce true quando il cambio password va a buon fine, undefined se l'utente annulla.
@Component({
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  selector: 'app-change-password-dialog',
  styleUrl: './change-password-dialog.css',
  templateUrl: './change-password-dialog.html',
})
export class ChangePasswordDialog {
  private readonly fb = inject(FormBuilder);
  private readonly userService = inject(UserService);
  private readonly auth = inject(AuthService);
  // MatDialogRef<Componente, TipoRisultato> permette di chiudere questa dialog restituendo un booleano.
  private readonly dialogRef = inject(MatDialogRef<ChangePasswordDialog, boolean>);

  // Signal di stato per il salvataggio, eventuali errori e visibilità delle tre password.
  readonly saving = signal(false);
  readonly errorMsg = signal<string | null>(null);
  readonly hideCurrentPassword = signal(true);
  readonly hideNewPassword = signal(true);
  readonly hideConfirmPassword = signal(true);

  // fb.nonNullable.group(): reset() ripristina stringhe vuote invece di null.
  readonly form = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required]],
    newPassword: [
      '',
      [
        Validators.required,
        Validators.minLength(8),
        Validators.maxLength(72),
        Validators.pattern(PASSWORD_PATTERN),
      ],
    ],
    confirmPassword: ['', [Validators.required]],
  });

  // Invia PATCH /api/users/me/password; chiude la dialog SOLO se la chiamata riesce.
  save(): void {
    this.errorMsg.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    // Destructuring dei valori correnti del form.
    const { currentPassword, newPassword, confirmPassword } = this.form.getRawValue();
    if (newPassword !== confirmPassword) {
      this.errorMsg.set('La nuova password e la conferma non coincidono.');
      return;
    }

    this.saving.set(true);
    this.userService
      .changeMyPassword({ currentPassword, newPassword })
      // finalize() viene eseguito sempre (successo o errore) per riabilitare i pulsanti.
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (err: unknown) => {
          this.errorMsg.set(this.extractMessage(err));
        },
      });
  }

  private extractMessage(err: unknown): string {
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
    return 'Impossibile cambiare la password.';
  }
}