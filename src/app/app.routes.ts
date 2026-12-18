import { Routes } from '@angular/router';
import { guestGuard } from './core/guards/auth-guard';
import { BookDetail } from './pages/book-detail/book-detail';
import { BookList } from './pages/book-list/book-list';
import { Cart } from './pages/cart/cart';
import { Home } from './pages/home/home';
import { NotFound } from './pages/not-found/not-found';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'books', component: BookList },
  { path: 'books/:id', component: BookDetail },
  { path: 'cart', component: Cart },
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
    canActivate: [guestGuard],
  },
  {
    path: 'register',
    loadComponent: () => import('./pages/register/register').then((m) => m.Register),
    canActivate: [guestGuard],
  },
  { path: '**', component: NotFound },
];