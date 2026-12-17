export type BookFormat = 'PHYSICAL' | 'EBOOK' | 'AUDIOBOOK';
export type CartItemType = 'PURCHASE' | 'RENTAL';

export interface ShelfTheme {
  wall: string;
  night: string;
  ink: string;
  inkN: string;
  wood: string;
  back: string;
  sign: string;
  tag: string;
  floor: string;
  rug: string;
}

export interface CatalogBook {
  id: number;
  isbn: string;
  title: string;
  author: string;
  year: string;
  description: string;
  format: BookFormat;
  publisher: string;
  language: string;
  pageCount: number | null;
  durationMinutes: number | null;
  purchasePrice: number;
  rentalPrice: number;
  availableCopies: number | null;
  genreIndex: number;
  genreName: string;
  shelfIndex: number;
  shelfName: string;
  indexInGenre: number;
}

export interface ShelfGenre {
  index: number;
  shelfIndex: number;
  rowIndex: number;
  name: string;
  lead: string;
  palette: string[];
  books: CatalogBook[];
}

export interface ShelfCase {
  index: number;
  name: string;
  theme: ShelfTheme;
  genres: ShelfGenre[];
}

export interface CartEntry {
  id: number;
  book: CatalogBook;
  type: CartItemType;
  quantity: number;
}

export interface SearchSuggestions {
  genres: string[];
  authors: string[];
  books: CatalogBook[];
  total: number;
}

export interface ReadingEvent {
  schedule: string;
  title: string;
  description: string;
}