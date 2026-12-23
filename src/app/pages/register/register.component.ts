import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { IconComponent } from '../../shared/icon.component';
import { mensajeDeError } from '../../shared/errores';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  template: `
    <div class="auth-wrap">
      <div class="auth-brand">
        <span class="brand-mark">
          <app-icon name="health_and_safety" [size]="34" [fill]="true" />
        </span>
        <span class="brand-title">ScribeMed</span>
        <span class="brand-sub">Asistente clínico inteligente</span>
        <p class="brand-desc">
          Crea tu cuenta para capturar consultas, generar historias clínicas
          estructuradas y auditar cada edición.
        </p>
        <ul class="brand-points">
          <li><app-icon name="verified_user" [size]="18" /> Consentimiento y auditoría (HU13/HU17)</li>
          <li><app-icon name="cloud_done" [size]="18" /> Copia de seguridad en Google Drive</li>
          <li><app-icon name="groups" [size]="18" /> Roles: médico, enfermería y admin</li>
        </ul>
      </div>

      <form class="auth-card" [formGroup]="form" (ngSubmit)="submit()">
        <h1>Crear cuenta</h1>
        <p class="subtitle">Regístrate para empezar a documentar consultas</p>

        <label>
          Nombre completo
          <span class="input-icon">
            <app-icon name="badge" [size]="18" />
            <input formControlName="fullName" placeholder="Dr. Juan Pérez" />
          </span>
        </label>
        <label>
          Usuario
          <span class="input-icon">
            <app-icon name="person" [size]="18" />
            <input formControlName="username" autocomplete="username" placeholder="tu_usuario" />
          </span>
        </label>
        <label>
          Contraseña
          <span class="input-icon">
            <app-icon name="lock" [size]="18" />
            <input
              formControlName="password"
              type="password"
              autocomplete="new-password"
              placeholder="Mínimo 8 caracteres"
            />
          </span>
        </label>
        <label>
          Rol
          <span class="input-icon">
            <app-icon name="work" [size]="18" />
            <select formControlName="role">
              <option value="medico">Médico</option>
              <option value="enfermeria">Enfermería</option>
              <option value="admin">Admin</option>
            </select>
          </span>
        </label>

        @if (error()) {
          <p class="error alert">
            <app-icon name="error" [size]="16" /> {{ error() }}
          </p>
        }

        <button type="submit" [disabled]="form.invalid || loading()">
          <app-icon name="person_add" [size]="18" />
          {{ loading() ? 'Creando...' : 'Registrarme' }}
        </button>

        <p class="hint">
          ¿Ya tienes cuenta? <a routerLink="/login">Inicia sesión</a>
        </p>
      </form>
    </div>
  `,
  styles: [
    `
      .auth-wrap {
        min-height: 100vh;
        display: grid;
        grid-template-columns: 1fr 1fr;
        font-family: var(--font);
      }
      .auth-brand {
        background:
          radial-gradient(1200px 500px at 20% -10%, rgba(14, 143, 130, 0.35), transparent 60%),
          linear-gradient(160deg, var(--primary-900) 0%, var(--primary-800) 70%);
        color: #e8f1fb;
        display: flex;
        flex-direction: column;
        justify-content: center;
        padding: var(--sp-7) clamp(var(--sp-5), 6vw, var(--sp-7));
      }
      .brand-mark {
        display: grid;
        place-items: center;
        width: 60px;
        height: 60px;
        border-radius: var(--r-md);
        background: var(--accent-500);
        color: #fff;
        margin-bottom: var(--sp-5);
      }
      .brand-title {
        font-size: 2.2rem;
        font-weight: 800;
        letter-spacing: -0.02em;
        color: #fff;
        line-height: 1.1;
      }
      .brand-sub {
        font-size: var(--fs-md);
        color: #9db8d6;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        margin-top: var(--sp-1);
      }
      .brand-desc {
        margin-top: var(--sp-5);
        max-width: 42ch;
        color: #c9d9ec;
        font-size: var(--fs-md);
      }
      .brand-points {
        list-style: none;
        margin: var(--sp-4) 0 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        color: #dbe7f5;
        font-size: var(--fs-sm);
      }
      .brand-points li {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
      }
      .brand-points .material-symbols-outlined {
        color: var(--accent-500);
      }

      .auth-card {
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: var(--sp-4);
        padding: var(--sp-6) clamp(var(--sp-5), 6vw, var(--sp-7));
        background: var(--surface);
        max-width: 520px;
        width: 100%;
        margin: 0 auto;
      }
      h1 {
        margin: 0;
        font-size: var(--fs-2xl);
      }
      .subtitle {
        margin: calc(-1 * var(--sp-3)) 0 var(--sp-2);
        color: var(--ink-500);
        font-size: var(--fs-md);
      }
      label {
        gap: var(--sp-2);
      }
      .input-icon {
        position: relative;
        display: flex;
        align-items: center;
      }
      .input-icon .material-symbols-outlined {
        position: absolute;
        left: 0.7rem;
        color: var(--ink-400);
        font-size: 18px;
        pointer-events: none;
      }
      .input-icon input,
      .input-icon select {
        padding-left: 2.3rem;
        width: 100%;
      }
      .alert {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        background: var(--danger-100);
        border: 1px solid #fecaca;
        border-radius: var(--r-sm);
        padding: 0.55rem 0.75rem;
        margin: 0;
      }
      button {
        width: 100%;
        padding: 0.75rem;
        font-size: var(--fs-lg);
      }
      .hint {
        text-align: center;
        font-size: var(--fs-sm);
        color: var(--ink-500);
        margin: 0;
      }
      .hint a {
        font-weight: 600;
      }

      @media (max-width: 900px) {
        .auth-wrap {
          grid-template-columns: 1fr;
        }
        .auth-brand {
          padding: var(--sp-6) var(--sp-5) var(--sp-5);
        }
        .brand-title {
          font-size: 1.7rem;
        }
        .brand-desc,
        .brand-points {
          display: none;
        }
        .brand-mark {
          width: 48px;
          height: 48px;
          margin-bottom: var(--sp-3);
        }
        .auth-card {
          padding: var(--sp-5);
          justify-content: flex-start;
        }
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
      this.error.set(mensajeDeError(err, 'No se pudo crear la cuenta'));
    } finally {
      this.loading.set(false);
    }
  }
}
