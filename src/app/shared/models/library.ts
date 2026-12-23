import { BookFormat } from './book';

export type RentalStatus =
  | 'RESERVED'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'OVERDUE'
  | 'RETURNED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'TERMINATED';

export interface LibraryItem {
  bookId: number;
  title: string;
  authors: string[];
  coverPath?: string | null;
  format: BookFormat;
  purchased: boolean;
  purchasedAt?: string | null;
  rentalId?: number | null;
  rentalStatus?: RentalStatus | null;
  dueAt?: string | null;
  renewalDueAt?: string | null;
  canRead: boolean;
  canDownload: boolean;
  renewable: boolean;
}