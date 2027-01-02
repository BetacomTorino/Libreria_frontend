import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { User, UserRole, UserStatus } from '../../shared/models/auth';
import { API_BASE_URL } from '../config/api.config';

// Chiamate dell'area admin sugli utenti.
@Injectable({ providedIn: 'root' })
export class AdminUserService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/admin/users`;

  // tutti gli utenti, dal più recente
  list(): Observable<User[]> {
    return this.http.get<User[]>(this.url);
  }

  // ACTIVE riabilita o ripristina, DISABLED disabilita, DELETED elimina
  updateStatus(id: number, status: UserStatus): Observable<User> {
    return this.http.patch<User>(`${this.url}/${id}/status`, { status });
  }

  updateRole(id: number, role: UserRole): Observable<User> {
    return this.http.patch<User>(`${this.url}/${id}/role`, { role });
  }
}