import { BookFormat } from './book';

// Stati del noleggio (allineati a RentalStatus del backend).
export type RentalStatus =
  | 'RESERVED'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'OVERDUE'
  | 'RETURNED'
  | 'EXPIRED'
  | 'TERMINATED'
  | 'CANCELLED';

// Rispecchia RentalDTO del backend (GET /api/rentals).
export interface Rental {
  id: number;
  orderItemId: number;
  userId: number;
  username: string;
  bookId: number;
  bookTitle: string;
  bookFormat: BookFormat;
  previousRentalId?: number | null;
  status: RentalStatus;
  pickedUpAt?: string | null;
  startAt?: string | null;
  dueAt?: string | null;
  returnedAt?: string | null;
  penaltyAmount?: number | null;
  penaltyPaidAt?: string | null;
}
