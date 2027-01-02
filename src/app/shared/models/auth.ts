export type UserRole = 'USER' | 'AUTHOR' | 'ADMIN';

export type UserStatus = 'ACTIVE' | 'DISABLED' | 'DELETED';

export interface User {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  photoPath: string | null;
  street: string | null;
  city: string | null;
  zipCode: string | null;
  province: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
    // data di eliminazione, finché l'account si può recuperare
  deletedAt?: string | null;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
}

export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone: string;
  street: string;
  city: string;
  zipCode: string;
  province: string;
}

export interface ApiFieldError {
  field: string;
  code: string;
  msg: string;
}

export interface ApiErrorResponse {
  timestamp?: string;
  status: number;
  code: string;
  msg: string;
  path?: string;
  fieldErrors?: ApiFieldError[];
}

export interface ParsedAuthError {
  message: string;
  fieldErrors: Record<string, string>;
}