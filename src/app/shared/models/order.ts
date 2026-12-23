import { BookFormat } from './book';
import { ItemType } from './cart';

export type DeliveryMethod = 'SHIPPING' | 'STORE_PICKUP';

export type OrderStatus =
  | 'PAID'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'PICKED_UP'
  | 'COMPLETED'
  | 'CANCELLED';

export interface CheckoutRequest {
  cardNumber: string;
  deliveryMethod?: DeliveryMethod | null;
  shippingStreet?: string | null;
  shippingCity?: string | null;
  shippingZipCode?: string | null;
  shippingProvince?: string | null;
}

export interface OrderItem {
  id: number;
  bookId: number;
  bookTitle: string;
  bookFormat: BookFormat;
  type: ItemType;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Order {
  id: number;
  userId: number;
  username: string;
  createdAt: string;
  totalAmount: number;
  cardLast4: string;
  deliveryMethod: DeliveryMethod | null;
  shippingStreet: string | null;
  shippingCity: string | null;
  shippingZipCode: string | null;
  shippingProvince: string | null;
  status: OrderStatus;
  shippedAt: string | null;
  deliveredAt: string | null;
  pickedUpAt: string | null;
  items: OrderItem[];
}