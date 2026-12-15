export type BookFormat = 'PHYSICAL' | 'EBOOK' | 'AUDIOBOOK'
export interface Author{
    id:number;
    firstName: string;
    lastName: string;

}

export interface Category{
    id:number;
    name: string;
}

export interface Genre{
    id:number;
    name: string;
}

export interface Book{
    id:number;
    isbn:string;
    title: string;
    description: string;
    format: BookFormat;
    publisher : string;
    publicationDate: string;
    purchasePrice: number;
    rentalPrice: number;
    coverPath: string | null;
    category: Category;
    pageCount: number | null;
    durationMinutes:number | null;
    avaibleCopies: number | null;
    avaible: boolean;
    averageRating: number | null;
    reviewCount: number;
    authors: Author[];
    genres: Genre[];

}