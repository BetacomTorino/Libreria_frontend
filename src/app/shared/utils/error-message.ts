import { HttpErrorResponse } from '@angular/common/http';

// Testo da mostrare all'utente: usa il messaggio del backend (campo "msg") se c'è.
export function errorMessage(err: unknown, fallback = 'Operazione non riuscita, riprova.'): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Impossibile contattare il server.';
    if (typeof err.error?.msg === 'string') return err.error.msg;
  }
  return fallback;
}