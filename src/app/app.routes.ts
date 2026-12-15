import { Routes } from '@angular/router';
import { BookList } from './pages/book-list/book-list';
import { Home } from './pages/home/home';
import { BookDetail } from './pages/book-detail/book-detail';
import { Cart } from './pages/cart/cart';
import { NotFound } from './pages/not-found/not-found';

export const routes: Routes = [
    {path:'',component:Home},
    {path:'books',component:BookList},
    {path:'books/:id',component:BookDetail},
    {path:'cart',component:Cart},
    {path:'**',component:NotFound},
];
