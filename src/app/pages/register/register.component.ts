import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="login-wrap">
      <form class="login-card" [formGroup]="form" (ngSubmit)="submit()">
        <h1>ScribeMed</h1>
        <p class="subtitle">Crear cuenta</p>

        <label>Nombre completo
          <input formControlName="fullName" />
        </label>
        <label>Usuario
          <input formControlName="username" autocomplete="username" />
        </label>
        <label>Contrasena
          <input formControlName="password" type="password" autocomplete="new-password" />
        </label>
        <label>Rol
          <select formControlName="role">
            <option value="medico">Medico</option>
            <option value="enfermeria">Enfermeria</option>
            <option value="admin">Admin</option>
          </select>
        </label>

        @if (error()) {
          <p class="error">{{ error() }}</p>
        }

        <button type="submit" [disabled]="form.invalid || loading()">
          {{ loading() ? 'Creando...' : 'Registrarme' }}
        </button>

        <p class="hint">¿Ya tienes cuenta? <a routerLink="/login">Inicia sesion</a></p>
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
        width: 340px;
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
      input,
      select {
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
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    fullName: ['', Validators.required],
    username: ['', [Validators.required, Validators.minLength(3)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    role: ['medico', Validators.required],
  });

  async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      const { fullName, username, password, role } = this.form.getRawValue();
      await this.auth.register(username, fullName, password, role);
      this.router.navigate(['/dashboard']);
    } catch (err: any) {
      this.error.set(err?.error?.detail ?? 'No se pudo crear la cuenta');
    } finally {
      this.loading.set(false);
    }
  }
}
