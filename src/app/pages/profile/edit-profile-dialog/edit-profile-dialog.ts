import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/services/auth-service';
import { UserService } from '../../../core/services/user-service';
import { User } from '../../../shared/models/auth';
import { UserProfileRequest } from '../../../shared/models/user';

// Regex allineate alle annotazioni Jakarta Validation di UserProfileReq nel backend.
const PHONE_PATTERN = /^[0-9+ ]{6,20}$/;
const ZIP_PATTERN = /^[0-9]{5}$/;
const PROVINCE_PATTERN = /^[A-Za-z]{2}$/;

// Dialog modale Angular Material per modificare i dati personali e l'indirizzo dell'utente.
@Component({
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  selector: 'app-edit-profile-dialog',
  styleUrl: './edit-profile-dialog.css',
  templateUrl: './edit-profile-dialog.html',
})
export class EditProfileDialog {
  private readonly fb = inject(FormBuilder);
  private readonly userService = inject(UserService);
  private readonly auth = inject(AuthService);
  // MatDialogRef permette di chiudere questa specifica dialog e restituire un risultato (User) al componente chiamante.
  private readonly dialogRef = inject(MatDialogRef<EditProfileDialog, User>);
  // MAT_DIALOG_DATA è il token DI con cui Angular Material passa i dati iniziali alla dialog (data: { user }).
  readonly user = inject<User>(MAT_DIALOG_DATA);

  readonly saving = signal(false);
  readonly errorMsg = signal<string | null>(null);

  // fb.nonNullable.group() crea un FormGroup tipizzato precompilato con i dati attuali ricevuti dalla dialog.
  readonly form = this.fb.nonNullable.group({
    username: [
      this.user.username ?? '',
      [Validators.required, Validators.minLength(3), Validators.maxLength(50)],
    ],
    email: [this.user.email ?? '', [Validators.required, Validators.email]],
    firstName: [this.user.firstName ?? '', [Validators.required, Validators.maxLength(100)]],
    lastName: [this.user.lastName ?? '', [Validators.required, Validators.maxLength(100)]],
    phone: [this.user.phone ?? '', [Validators.pattern(PHONE_PATTERN)]],
    street: [this.user.street ?? '', [Validators.maxLength(255)]],
    city: [this.user.city ?? '', [Validators.maxLength(255)]],
    zipCode: [this.user.zipCode ?? '', [Validators.pattern(ZIP_PATTERN)]],
    province: [this.user.province ?? '', [Validators.pattern(PROVINCE_PATTERN)]],
  });

  // Salva via PUT /api/users/me; chiude la dialog SOLO se la chiamata va a buon fine.
  save(): void {
    this.errorMsg.set(null);
    if (this.form.invalid) {
      // markAllAsTouched() forza la visualizzazione degli errori <mat-error> sui campi non validi.
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    // "|| undefined" evita di inviare stringhe vuote sui campi opzionali che fallirebbero la @Pattern lato backend.
    const req: UserProfileRequest = {
      username: raw.username.trim(),
      email: raw.email.trim(),
      firstName: raw.firstName.trim(),
      lastName: raw.lastName.trim(),
      phone: raw.phone.trim() || undefined,
      street: raw.street.trim() || undefined,
      city: raw.city.trim() || undefined,
      zipCode: raw.zipCode.trim() || undefined,
      province: raw.province.trim().toUpperCase() || undefined,
    };

    this.saving.set(true);
    this.userService
      .updateMyProfile(req)
      // finalize() si esegue sempre (successo o errore) per riabilitare i pulsanti.
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (updated) => {
          // Restituisce l'oggetto User aggiornato a afterClosed() nel componente Profile.
          this.dialogRef.close(updated);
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
    return 'Impossibile aggiornare il profilo.';
  }
}