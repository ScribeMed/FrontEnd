import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

export interface TokenResponse {
  access_token: string;
  token_type: string;
  username: string;
  role: string;
}

export interface SessionUser {
  username: string;
  role: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly TOKEN_KEY = 'scribemed_token';
  private readonly USER_KEY = 'scribemed_user';

  readonly token = signal<string | null>(localStorage.getItem(this.TOKEN_KEY));
  readonly user = signal<SessionUser | null>(this.readStoredUser());
  readonly isLoggedIn = computed(() => !!this.token());

  private readStoredUser(): SessionUser | null {
    const raw = localStorage.getItem(this.USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as SessionUser;
    } catch {
      return null;
    }
  }

  async register(
    username: string,
    fullName: string,
    password: string,
    role: string
  ): Promise<TokenResponse> {
    const res = await firstValueFrom(
      this.http.post<TokenResponse>(`${environment.apiUrl}/auth/register`, {
        username,
        full_name: fullName,
        password,
        role,
      })
    );
    this.persist(res);
    return res;
  }

  async login(username: string, password: string): Promise<TokenResponse> {
    const body = new URLSearchParams();
    body.set('username', username);
    body.set('password', password);

    const res = await firstValueFrom(
      this.http.post<TokenResponse>(`${environment.apiUrl}/auth/login`, body, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      })
    );
    this.persist(res);
    return res;
  }

  logout(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.token.set(null);
    this.user.set(null);
    this.router.navigate(['/login']);
  }

  /** Headers de autorizacion para las llamadas autenticadas. */
  authHeaders(): Record<string, string> {
    return this.token() ? { Authorization: `Bearer ${this.token()}` } : {};
  }

  private persist(res: TokenResponse): void {
    localStorage.setItem(this.TOKEN_KEY, res.access_token);
    localStorage.setItem(
      this.USER_KEY,
      JSON.stringify({ username: res.username, role: res.role })
    );
    this.token.set(res.access_token);
    this.user.set({ username: res.username, role: res.role });
  }
}
