export type BookFormat = 'PHYSICAL' | 'EBOOK' | 'AUDIOBOOK';

export type BookStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';

export type CatalogSort = 'TITLE' | 'PRICE_ASC' | 'PRICE_DESC' | 'NEWEST';

export interface Author {
  id: number;
  firstName: string;
  lastName: string;
  photoPath?: string | null;
}

export interface Category {
  id: number;
  name: string;
}

export interface Genre {
  id: number;
  name: string;
}

export interface Language {
  id: number;
  lang: string;
}

export interface Book {
  id: number;
  isbn: string;
  title: string;
  description: string;
  format: BookFormat;
  status: BookStatus;
  language: Language;
  publisher: string;
  publicationDate: string;
  purchasePrice: number;
  rentalPrice: number;
  coverPath?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  category: Category;
  pageCount?: number | null;
  durationMinutes?: number | null;
  availableCopies?: number | null;
  available: boolean;
  hasFile: boolean;
  averageRating?: number | null;
  reviewCount?: number | null;
  authors: Author[];
  genres: Genre[];
}

export interface PageInfo {
  size: number;
  number: number;
  totalElements: number;
  totalPages: number;
}

export interface Page<T> {
  content: T[];
  page: PageInfo;
}

export interface CatalogFilter {
  q?: string;
  format?: BookFormat;
  categoryId?: number;
  genreId?: number;
  languageId?: number;
  minPrice?: number;
  maxPrice?: number;
  onlyAvailable?: boolean;
  sort?: CatalogSort;
  page?: number;
  size?: number;
}
