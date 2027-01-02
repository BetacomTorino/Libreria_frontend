import { Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

// Cornice dell'area admin: menu a sinistra, pagina scelta a destra (router-outlet).
@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatListModule, MatIconModule],
  selector: 'app-admin-layout',
  styleUrl: './admin-layout.css',
  templateUrl: './admin-layout.html',
})
export class AdminLayout {
  // per ogni nuova pagina admin si aggiunge una riga qui e una rotta in app.routes.ts
  readonly links = [
    { path: 'approvals', label: 'Libri da approvare', icon: 'fact_check' },
    { path: 'author-requests', label: 'Richieste autore', icon: 'how_to_reg' },
    { path: 'users', label: 'Utenti', icon: 'group' },
    { path: 'orders', label: 'Ordini', icon: 'receipt_long' },
  ];
}