import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, IconComponent],
  template: `
    <div class="auth-wrap">
      <div class="auth-brand">
        <span class="brand-mark">
          <app-icon name="health_and_safety" [size]="34" [fill]="true" />
        </span>
        <span class="brand-title">ScribeMed</span>
        <span class="brand-sub">Asistente clínico inteligente</span>
        <p class="brand-desc">
          Documentación clínica asistida por IA durante la consulta ambulatoria:
          transcripción, extracción de entidades y historia clínica en FHIR.
        </p>
        <ul class="brand-points">
          <li><app-icon name="mic" [size]="18" /> Transcripción con Whisper</li>
          <li><app-icon name="neurology" [size]="18" /> Entidades médicas con NLP</li>
          <li><app-icon name="description" [size]="18" /> Historia clínica en FHIR</li>
        </ul>
      </div>

      <form class="auth-card" [formGroup]="form" (ngSubmit)="submit()">
        <h1>Iniciar sesión</h1>
        <p class="subtitle">Ingresa con tu usuario y contraseña</p>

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
              [type]="passwordVisible() ? 'text' : 'password'"
              autocomplete="current-password"
              placeholder="••••••••"
            />
            <!-- Mostrar/ocultar contraseña (accesibilidad: aria-pressed + target >= 24px) -->
            <button
              type="button"
              class="toggle-pass"
              (click)="passwordVisible.set(!passwordVisible())"
              [attr.aria-label]="passwordVisible() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
              [attr.aria-pressed]="passwordVisible()"
            >
              <app-icon [name]="passwordVisible() ? 'visibility_off' : 'visibility'" [size]="18" />
            </button>
          </span>
        </label>

        @if (error()) {
          <p class="error alert">
            <app-icon name="error" [size]="16" /> {{ error() }}
          </p>
        }

        <button type="submit" [disabled]="form.invalid || loading()">
          <app-icon name="login" [size]="18" />
          {{ loading() ? 'Ingresando...' : 'Ingresar' }}
        </button>

        <p class="hint">Los usuarios los crea el administrador</p>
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

      /* Panel de marca */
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

      /* Tarjeta de acceso */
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
      .input-icon input {
        padding-left: 2.3rem;
        padding-right: 2.4rem; /* espacio para el boton de ojo */
        width: 100%;
      }
      /* Mostrar/ocultar contraseña: target >= 24px (WCAG 2.5.8) */
      .toggle-pass {
        position: absolute;
        right: 0.2rem;
        width: 28px;
        height: 28px;
        display: grid;
        place-items: center;
        padding: 0;
        border: none;
        background: transparent;
        color: var(--ink-400);
        border-radius: var(--r-sm);
        cursor: pointer;
      }
      .toggle-pass:hover {
        background: transparent;
        color: var(--ink-700);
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

      /* Móvil: una sola columna, marca resumida */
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
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  /** Muestra/oculta la contraseña del login (WCAG: control con aria-pressed). */
  readonly passwordVisible = signal(false);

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
      // HU01: literal exacto del criterio de aceptacion de la tesis
      this.error.set('Credenciales inválidas, intente nuevamente');
    } finally {
      this.loading.set(false);
    }
  }
}
