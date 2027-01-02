import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/guards/auth-guard';
import { BookDetail } from './pages/book-detail/book-detail';
import { BookList } from './pages/book-list/book-list';
import { Cart } from './pages/cart/cart';
import { Home } from './pages/home/home';
import { NotFound } from './pages/not-found/not-found';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'books', component: BookList },
  { path: 'books/:id', component: BookDetail },
  {
    path: 'authors/:id',
    loadComponent: () => import('./pages/author-public/author-public').then((m) => m.AuthorPublic),
  },
  { path: 'cart', component: Cart, canActivate: [authGuard] },
  {
    // il controllo sul ruolo vale per tutte le pagine in children
    path: 'admin',
    loadComponent: () =>
      import('./pages/admin/admin-layout/admin-layout').then((m) => m.AdminLayout),
    canActivate: [roleGuard('ADMIN')],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'approvals' },
      {
        path: 'approvals',
        loadComponent: () =>
          import('./pages/admin/book-approval/book-approval').then((m) => m.BookApproval),
      },
      {
        path: 'author-requests',
        loadComponent: () =>
          import('./pages/admin/author-requests/author-requests').then((m) => m.AuthorRequests),
      },
      {
        path: 'users',
        loadComponent: () => import('./pages/admin/users/users').then((m) => m.Users),
      },
      {
        path: 'orders',
        loadComponent: () => import('./pages/admin/orders/orders').then((m) => m.Orders),
      },
    ],
  },
  // Rotte protette da authGuard e caricate in lazy loading per ridurre il bundle iniziale.
  {
    path: 'library',
    loadComponent: () => import('./pages/library/library').then((m) => m.Library),
    canActivate: [authGuard],
  },
  {
    path: 'profile',
    loadComponent: () => import('./pages/profile/profile').then((m) => m.Profile),
    canActivate: [authGuard],
  },
  {
    path: 'checkout',
    loadComponent: () => import('./pages/checkout/checkout').then((m) => m.Checkout),
    canActivate: [authGuard],
  },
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
  {
    path: 'studio',
    loadComponent: () => import('./pages/author-studio/author-studio').then((m) => m.AuthorStudio),
    canActivate: [roleGuard('AUTHOR', 'ADMIN')],
  },
  {
    path: 'orders',
    loadComponent: () => import('./pages/my-orders/my-orders').then((m) => m.MyOrders),
    canActivate: [authGuard],
  },
  {
    path: 'rentals',
    loadComponent: () => import('./pages/my-rentals/my-rentals').then((m) => m.MyRentals),
    canActivate: [authGuard],
  },
  { path: '**', component: NotFound },
];