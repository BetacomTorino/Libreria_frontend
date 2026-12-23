// Modelli (interface TypeScript) per la pagina profilo utente.
// Servono solo a tipizzare i dati scambiati con il backend: non generano codice JavaScript a runtime.

// Corpo della richiesta PUT /api/users/me (allineato al DTO Java UserProfileReq).
// Il punto interrogativo (?) indica campi opzionali: si possono inviare anche solo quelli valorizzati.
export interface UserProfileRequest {
  username?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  street?: string;
  city?: string;
  zipCode?: string;
  province?: string;
}

// Corpo della richiesta PATCH /api/users/me/password (allineato al DTO Java UserPasswordReq).
// Qui entrambi i campi sono obbligatori (nessun ?).
export interface UserPasswordRequest {
  currentPassword: string;
  newPassword: string;
}