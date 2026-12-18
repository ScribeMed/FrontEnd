import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="login-wrap">
      <form class="login-card" [formGroup]="form" (ngSubmit)="submit()">
        <h1>ScribeMed</h1>
        <p class="subtitle">Asistente clinico inteligente</p>

        <label>Usuario
          <input formControlName="username" autocomplete="username" />
        </label>
        <label>Contrasena
          <input
            formControlName="password"
            type="password"
            autocomplete="current-password"
          />
        </label>

        @if (error()) {
          <p class="error">{{ error() }}</p>
        }

        <button type="submit" [disabled]="form.invalid || loading()">
          {{ loading() ? 'Ingresando...' : 'Ingresar' }}
        </button>

        <p class="hint">
          ¿Sin cuenta? <a routerLink="/register">Registrate aqui</a>
        </p>
      </form>
    </div>
  `,
  styles: [
    `
      .login-wrap {
        min-height: 100vh;
        display: grid;
        place-items: center;
        background: #f4f6fb;
        font-family: system-ui, sans-serif;
      }
      .login-card {
        background: #fff;
        padding: 2rem;
        border-radius: 12px;
        box-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
        width: 320px;
        display: flex;
        flex-direction: column;
        gap: 0.9rem;
      }
      h1 {
        margin: 0;
        color: #1a5fb4;
        font-size: 1.6rem;
      }
      .subtitle {
        margin: 0 0 0.5rem;
        color: #667;
        font-size: 0.9rem;
      }
      label {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        font-size: 0.85rem;
        color: #334;
      }
      input {
        padding: 0.6rem;
        border: 1px solid #ccd;
        border-radius: 8px;
        font-size: 0.95rem;
      }
      button {
        padding: 0.7rem;
        background: #1a5fb4;
        color: #fff;
        border: 0;
        border-radius: 8px;
        font-size: 1rem;
        cursor: pointer;
      }
      button:disabled {
        opacity: 0.6;
      }
      .error {
        color: #c0392b;
        font-size: 0.85rem;
        margin: 0;
      }
      .hint {
        font-size: 0.8rem;
        color: #667;
        text-align: center;
        margin: 0;
      }
    `,
  ],
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      const { username, password } = this.form.getRawValue();
      await this.auth.login(username, password);
      this.router.navigate(['/dashboard']);
    } catch {
      this.error.set('Usuario o contrasena incorrectos');
    } finally {
      this.loading.set(false);
    }
  }
}
