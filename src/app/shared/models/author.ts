// Union type: ammette solo una di queste tre stringhe esatte (allineato all'enum Java RequestStatus).
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

// Scheda pubblica di un autore (allineata ad AuthorDTO del backend).
// "| null" indica che il backend può restituire esplicitamente null; "?" indica che il campo può mancare del tutto.
export interface AuthorProfile {
  id: number;
  firstName: string;
  lastName: string;
  biography?: string | null;
  photoPath?: string | null;
  // true se la scheda autore è già collegata a un account utente registrato.
  hasAccount?: boolean;
  // Valorizzato solo per l'admin.
  userId?: number;
}

// Richiesta per diventare autore (allineata ad AuthorRequestDTO).
export interface AuthorRequest {
  id: number;
  userId: number;
  username: string;
  // ID e nome della scheda autore esistente eventualmente rivendicata dall'utente.
  claimedAuthorId?: number | null;
  claimedAuthorName?: string | null;
  biography: string;
  status: RequestStatus;
  rejectionReason?: string | null;
  // Date serializzate dal backend come stringhe ISO-8601.
  createdAt: string;
  decidedAt?: string | null;
}

// Payload per inviare o aggiornare una richiesta autore (allineato ad AuthorRequestReq).
export interface AuthorRequestInput {
  id?: number;
  biography: string;
  // Facoltativo: se omesso o null, all'approvazione l'admin crea una nuova scheda autore.
  claimedAuthorId?: number | null;
}