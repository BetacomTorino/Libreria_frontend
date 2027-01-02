import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/services/auth-service';
import { CartService } from '../../core/services/cart-service';

@Component({
  imports: [
    FormsModule,
    RouterLink,
    RouterLinkActive,
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatDividerModule,
    MatBadgeModule,
  ],
  selector: 'app-navbar',
  styleUrl: './navbar.css',
  templateUrl: './navbar.html',
})
export class Navbar {
  readonly cart = inject(CartService);
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  // Testo della barra di ricerca rapida presente nell'header (desktop).
  readonly searchQuery = signal('');

  // Iniziali mostrate nell'avatar compatto del pulsante utente.
  readonly userInitials = computed(() => {
    const user = this.auth.currentUser();
    if (!user) return '';
    const first = user.firstName?.trim().charAt(0) ?? '';
    const last = user.lastName?.trim().charAt(0) ?? '';
    const initials = `${first}${last}`.toUpperCase();
    return initials || user.username.trim().charAt(0).toUpperCase();
  });

  // Coerente con app.routes.ts: /studio è accessibile sia ad AUTHOR che ad ADMIN.
  readonly canOpenStudio = computed(() => {
    const role = this.auth.currentUser()?.role;
    return role === 'AUTHOR' || role === 'ADMIN';
  });

  // Avvia la ricerca sul catalogo da qualsiasi pagina dell'app.
  onSearch(): void {
    const q = this.searchQuery().trim();
    void this.router.navigate(['/books'], {
      queryParams: q ? { q } : undefined,
    });
  }

  onLogout(): void {
    this.auth.logout().subscribe(() => {
      void this.router.navigate(['/']);
    });
  }
}