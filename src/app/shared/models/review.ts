export interface Review {}
// Modelli TypeScript per recensioni e messaggi sotto le recensioni (allineati ai DTO Java del backend).

// Recensione restituita dal backend (allineata a ReviewDTO).
export interface Review {
  id: number;
  bookId: number;
  userId: number;
  username: string;
  rating: number;
  text: string;
  createdAt: string;
  updatedAt?: string | null;
}

// Payload per POST /api/books/{bookId}/reviews (allineato a ReviewReq - ValidationGroup.Create).
export interface ReviewCreateRequest {
  rating: number;
  text: string;
}

// Payload per PUT /api/user/me/reviews (allineato a ReviewReq - ValidationGroup.Update).
export interface ReviewUpdateRequest {
  id: number;
  rating: number;
  text: string;
}

// Messaggio in risposta a una recensione (allineato a ReviewMessageDTO).
export interface ReviewMessage {
  id: number;
  reviewId: number;
  senderId: number;
  senderUsername: string;
  // true se il messaggio è dell'autore della recensione, false se è dell'autore del libro.
  fromReviewer: boolean;
  text: string;
  createdAt: string;
  updatedAt?: string | null;
}

// Payload per POST /api/reviews/{reviewId}/messages (allineato a ReviewMessageReq - Create).
export interface ReviewMessageCreateRequest {
  text: string;
}

// Payload per PUT /api/users/me/review-messages (allineato a ReviewMessageReq - Update).
export interface ReviewMessageUpdateRequest {
  id: number;
  text: string;
}