import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  FormGroupDirective,
  NgForm,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { catchError, finalize, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../core/services/auth-service';
import { RegisterRequest } from '../../shared/models/auth';

export const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s])\S{8,72}$/;

const passwordsMatchValidator: ValidatorFn = (
  group: AbstractControl,
): ValidationErrors | null => {
  const password = group.get('password')?.value;
  const confirmPassword = group.get('confirmPassword')?.value;

  if (!password || !confirmPassword) {
    return null;
  }

  return password === confirmPassword ? null : { passwordMismatch: true };
};

class ConfirmPasswordErrorStateMatcher implements ErrorStateMatcher {
  isErrorState(
    control: AbstractControl | null,
    form: FormGroupDirective | NgForm | null,
  ): boolean {
    const isSubmitted = !!form?.submitted;
    const isInteracted = !!(control && (control.dirty || control.touched || isSubmitted));
    const invalidControl = !!(control && control.invalid && isInteracted);
    const hasMismatch = !!(
      control?.parent?.hasError('passwordMismatch') && isInteracted
    );
    return invalidControl || hasMismatch;
  }
}

@Component({
  selector: 'app-register',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class Register {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly hidePassword = signal(true);
  readonly hideConfirmPassword = signal(true);
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly confirmErrorMatcher = new ConfirmPasswordErrorStateMatcher();

  readonly form = this.fb.nonNullable.group(
    {
      username: [
        '',
        [Validators.required, Validators.minLength(3), Validators.maxLength(50)],
      ],
      email: ['', [Validators.required, Validators.email]],
      password: [
        '',
        [
          Validators.required,
          Validators.minLength(8),
          Validators.maxLength(72),
          Validators.pattern(STRONG_PASSWORD_REGEX),
        ],
      ],
      confirmPassword: ['', [Validators.required]],
      firstName: ['', [Validators.required, Validators.maxLength(100)]],
      lastName: ['', [Validators.required, Validators.maxLength(100)]],
      phone: [
        '',
        [Validators.required, Validators.pattern(/^[0-9+ ]{6,20}$/)],
      ],
      street: ['', [Validators.required, Validators.maxLength(255)]],
      city: ['', [Validators.required, Validators.maxLength(255)]],
      zipCode: ['', [Validators.required, Validators.pattern(/^[0-9]{5}$/)]],
      province: [
        '',
        [Validators.required, Validators.pattern(/^[A-Za-z]{2}$/)],
      ],
    },
    { validators: passwordsMatchValidator },
  );

  private readonly passwordValue = toSignal(
    this.form.controls.password.valueChanges,
    { initialValue: '' },
  );

  readonly passwordChecks = computed(() => {
    const value = this.passwordValue();
    return {
      length: value.length >= 8 && value.length <= 72,
      upper: /[A-Z]/.test(value),
      lower: /[a-z]/.test(value),
      digit: /\d/.test(value),
      special: /[^A-Za-z0-9\s]/.test(value),
      hasSpaces: /\s/.test(value),
    };
  });

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.errorMessage.set(null);
    this.isSubmitting.set(true);

    const raw = this.form.getRawValue();
    const payload: RegisterRequest = {
      username: raw.username.trim(),
      email: raw.email.trim(),
      password: raw.password,
      firstName: raw.firstName.trim(),
      lastName: raw.lastName.trim(),
      phone: raw.phone.trim(),
      street: raw.street.trim(),
      city: raw.city.trim(),
      zipCode: raw.zipCode.trim(),
      province: raw.province.trim().toUpperCase(),
    };

    this.authService
      .register(payload)
      .pipe(
        switchMap(() =>
          this.authService
            .login({ username: payload.username, password: payload.password })
            .pipe(
              map(() => true),
              catchError(() => of(false)),
            ),
        ),
        finalize(() => this.isSubmitting.set(false)),
      )
      .subscribe({
        next: (loggedIn) => {
          if (loggedIn) {
            void this.router.navigate(['/']);
          } else {
            void this.router.navigate(['/login'], {
              queryParams: { registered: 'true' },
            });
          }
        },
        error: (err: unknown) => {
          const parsed = this.authService.parseAuthError(err);
          this.errorMessage.set(parsed.message);
          for (const [field, msg] of Object.entries(parsed.fieldErrors)) {
            const control = this.form.get(field);
            if (control) {
              control.setErrors({ server: msg });
              control.markAsTouched();
            }
          }
        },
      });
  }
}