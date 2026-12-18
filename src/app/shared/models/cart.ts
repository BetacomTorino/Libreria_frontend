import { BookFormat } from "../folder/book";

export type ItemType= 'PURCHASE' | 'RENTAL';
export interface CartItem{
    id: number;
    bookId:number;
    bookTitle: string;
    coverPath: string |null;
    bookFormat: BookFormat;
    type: ItemType;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    renewalOfRentalId: number | null;
    createdAt: string;
}