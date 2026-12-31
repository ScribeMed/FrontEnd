import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { AudioService } from '../core/audio.service';
import { IconComponent } from './icon.component';

/** Título de la barra superior según la ruta activa. */
const TITULOS: [RegExp, string][] = [
  [/^\/dashboard/, 'Panel'],
  [/^\/grabacion/, 'Nueva consulta'],
  [/^\/pacientes\/\d+/, 'Historial del paciente'],
  // M4: el topbar refleja el titulo real de la vista (HU14), no "Pacientes"
  [/^\/pacientes/, 'Historial de Consultas'],
  [/^\/consultas\//, 'Consulta clínica'],
  [/^\/admin/, 'Administración'],
];

/**
 * Armazón de la aplicación autenticada: sidebar de navegación
 * (drawer en móvil) + barra superior con el título de la ruta.
 * Las páginas solo renderizan su contenido dentro de <router-outlet/>.
 */
@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  template: `
    <div class="shell" [class.open]="drawer()">
      <!-- WCAG 2.4.1: saltar bloques — enlace visible solo con teclado -->
      <a class="skip-link" href="#contenido-principal">Saltar al contenido principal</a>
      <aside class="sidebar" aria-label="Navegación principal">
        <a class="brand" routerLink="/dashboard" (click)="onBrandClick($event)">
          <span class="brand-mark">
            <app-icon name="health_and_safety" [size]="24" [fill]="true" />
          </span>
          <span class="brand-name">
            ScribeMed
            <small>Asistente clínico</small>
          </span>
        </a>

        <!-- G4: cierre visible dentro del cajón móvil (el topbar queda debajo del drawer) -->
        <button
          class="drawer-close"
          type="button"
          (click)="cerrarDrawer()"
          aria-label="Cerrar menú de navegación"
        >
          <app-icon name="close" [size]="22" />
        </button>

        <nav class="nav">
          <a
            routerLink="/dashboard"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{ exact: true }"
            (click)="cerrarDrawer()"
          >
            <app-icon name="dashboard" [size]="20" />
            <span>Panel</span>
          </a>
          <a
            routerLink="/grabacion"
            routerLinkActive="active"
            (click)="navegarDesdeMenu($event, '/grabacion')"
          >
            <app-icon name="mic" [size]="20" />
            <span>Nueva consulta</span>
          </a>
          <a routerLink="/pacientes" routerLinkActive="active" (click)="cerrarDrawer()">
            <app-icon name="group" [size]="20" />
            <span>Pacientes</span>
          </a>
          @if (esAdmin()) {
            <a routerLink="/admin" routerLinkActive="active" (click)="cerrarDrawer()">
              <app-icon name="admin_panel_settings" [size]="20" />
              <span>Administración</span>
            </a>
          }
        </nav>

        <div class="side-foot">
          <div class="who">
            <span class="avatar">{{ inicial() }}</span>
            <span class="who-txt">
              <strong>{{ auth.user()?.username }}</strong>
              <small>{{ rolNombre() }}</small>
            </span>
          </div>
          <button class="salir" (click)="salir()">
            <app-icon name="logout" [size]="18" />
            <span>Salir</span>
          </button>
        </div>
      </aside>

      @if (drawer()) {
        <div class="backdrop" (click)="drawer.set(false)" aria-hidden="true"></div>
      }

      <div class="frame">
        <header class="topbar">
          <button
            class="hamburger"
            (click)="drawer.set(!drawer())"
            [attr.aria-expanded]="drawer()"
            [attr.aria-label]="drawer() ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'"
          >
            <app-icon [name]="drawer() ? 'close' : 'menu'" [size]="24" />
          </button>
          <h1 class="topbar-title">{{ titulo() }}</h1>
        </header>

        <main class="content" id="contenido-principal" tabindex="-1">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
      }
      /* WCAG 2.4.1: skip-link oculto hasta que recibe foco de teclado */
      .skip-link {
        position: absolute;
        left: -9999px;
        top: 0;
        z-index: 60;
        padding: 0.6rem 1rem;
        background: var(--primary-700);
        color: #fff;
        font-weight: 600;
        border-radius: 0 0 var(--r-sm) 0;
        text-decoration: none;
      }
      .skip-link:focus {
        left: 0;
      }
      .shell {
        display: flex;
        min-height: 100vh;
      }

      /* ── Sidebar ─────────────────────────────────────────── */
      .sidebar {
        width: var(--sidebar-w);
        flex-shrink: 0;
        background: linear-gradient(180deg, var(--primary-900) 0%, var(--primary-800) 100%);
        color: #dbe7f5;
        display: flex;
        flex-direction: column;
        position: sticky;
        top: 0;
        height: 100vh;
        z-index: 40;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        padding: var(--sp-5) var(--sp-4);
        text-decoration: none;
        color: #fff;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }
      .brand-mark {
        display: grid;
        place-items: center;
        width: 40px;
        height: 40px;
        border-radius: var(--r-sm);
        background: var(--accent-500);
        color: #fff;
        flex-shrink: 0;
      }
      .brand-name {
        font-size: 1.05rem;
        font-weight: 800;
        letter-spacing: -0.01em;
        display: flex;
        flex-direction: column;
        line-height: 1.2;
      }
      .brand-name small {
        font-size: 0.68rem;
        font-weight: 500;
        color: #9db8d6;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }

      .nav {
        display: flex;
        flex-direction: column;
        gap: var(--sp-1);
        padding: var(--sp-4) var(--sp-3);
        flex: 1;
      }
      .nav a {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        padding: 0.65rem var(--sp-3);
        border-radius: var(--r-sm);
        color: #c9d9ec;
        text-decoration: none;
        font-size: var(--fs-md);
        font-weight: 500;
        transition:
          background 0.15s var(--ease),
          color 0.15s var(--ease);
      }
      .nav a:hover {
        background: rgba(255, 255, 255, 0.08);
        color: #fff;
      }
      .nav a.active {
        background: var(--primary-600);
        color: #fff;
        font-weight: 600;
        box-shadow: inset 3px 0 0 var(--accent-500);
      }

      .side-foot {
        padding: var(--sp-4);
        border-top: 1px solid rgba(255, 255, 255, 0.08);
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
      }
      .who {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        min-width: 0;
      }
      .avatar {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: var(--accent-500);
        color: #fff;
        font-weight: 700;
        font-size: var(--fs-sm);
        display: grid;
        place-items: center;
        text-transform: uppercase;
        flex-shrink: 0;
      }
      .who-txt {
        display: flex;
        flex-direction: column;
        line-height: 1.25;
        min-width: 0;
      }
      .who-txt strong {
        color: #fff;
        font-size: var(--fs-sm);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .who-txt small {
        color: #9db8d6;
        font-size: var(--fs-xs);
        text-transform: capitalize;
      }
      .salir {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        width: 100%;
        padding: 0.5rem var(--sp-3);
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: var(--r-sm);
        background: transparent;
        color: #c9d9ec;
        font-size: var(--fs-sm);
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s var(--ease);
      }
      .salir:hover {
        background: rgba(255, 255, 255, 0.1);
        color: #fff;
      }

      /* ── Marco principal ─────────────────────────────────── */
      .frame {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        background: var(--bg);
      }
      .topbar {
        height: var(--topbar-h);
        background: var(--surface);
        border-bottom: 1px solid var(--line);
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        padding: 0 var(--sp-5);
        position: sticky;
        top: 0;
        z-index: 30;
      }
      .topbar-title {
        margin: 0;
        font-size: var(--fs-lg);
        font-weight: 700;
        color: var(--ink-900);
        letter-spacing: -0.01em;
      }
      .drawer-close {
        display: none;
      }
      .hamburger {
        display: none;
        align-items: center;
        justify-content: center;
        width: 40px;
        height: 40px;
        border: 1px solid var(--line);
        border-radius: var(--r-sm);
        background: var(--surface);
        color: var(--ink-700);
        cursor: pointer;
      }
      .content {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
      }
      .backdrop {
        display: none;
      }

      /* ── Tablet / móvil: sidebar como drawer ─────────────── */
      @media (max-width: 1023px) {
        .sidebar {
          position: fixed;
          left: 0;
          top: 0;
          transform: translateX(-100%);
          transition: transform 0.25s var(--ease);
          box-shadow: var(--shadow-3);
        }
        .shell.open .sidebar {
          transform: translateX(0);
        }
        .backdrop {
          display: block;
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.5);
          z-index: 35;
          animation: fade-up 0.2s var(--ease);
        }
        /* G4: cierre del cajón desde dentro (el topbar queda bajo el drawer) */
        .shell.open .drawer-close {
          display: grid;
          place-items: center;
          position: absolute;
          top: var(--sp-3);
          right: var(--sp-3);
          width: 36px;
          height: 36px;
          padding: 0;
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: var(--r-sm);
          background: rgba(255, 255, 255, 0.1);
          color: #fff;
          cursor: pointer;
        }
        .hamburger {
          display: inline-flex;
        }
        .topbar {
          padding: 0 var(--sp-4);
        }
      }
    `,
  ],
})
export class LayoutComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly audio = inject(AudioService);

  readonly drawer = signal(false);
  private readonly ruta = signal(this.router.url);

  readonly esAdmin = computed(() => this.auth.user()?.role === 'admin');

  readonly inicial = computed(() => (this.auth.user()?.username ?? '?').charAt(0));

  /** G3: nombre del rol con tilde (evita "Medico" en el pie del sidebar). */
  readonly rolNombre = computed(() => {
    const r = this.auth.user()?.role;
    if (r === 'admin') return 'Administrador';
    if (r === 'medico') return 'Médico';
    return r ?? '';
  });

  readonly titulo = computed(() => {
    const url = this.ruta().split('?')[0];
    return TITULOS.find(([re]) => re.test(url))?.[1] ?? 'ScribeMed';
  });

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.ruta.set(e.urlAfterRedirects));
  }

  cerrarDrawer(): void {
    this.drawer.set(false);
  }

  /** True mientras el microfono esta capturando (grabando o en pausa). */
  private get grabando(): boolean {
    const s = this.audio.state();
    return s === 'recording' || s === 'paused';
  }

  /**
   * Navegacion del sidebar con grabacion en curso: pide confirmacion antes
   * de abandonar la captura y libera el microfono si se acepta.
   */
  navegarDesdeMenu(e: Event, _ruta: string): void {
    this.cerrarDrawer();
    if (!this.grabando) return;
    const seguro = window.confirm(
      'Hay una grabación en curso. Se abandonará y la consulta quedará pendiente. ¿Continuar?'
    );
    if (!seguro) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    this.audio.reset();
  }

  /** Salir con grabacion en curso: confirmar y liberar el microfono. */
  salir(): void {
    this.cerrarDrawer();
    if (this.grabando) {
      const seguro = window.confirm(
        'Hay una grabación en curso. Se abandonará y la consulta quedará pendiente. ¿Salir?'
      );
      if (!seguro) return;
      this.audio.reset();
    }
    this.auth.logout();
  }

  /** G4: con el cajón abierto la marca solo cierra el menú (evita navegar sin querer). */
  onBrandClick(e: Event): void {
    if (this.drawer()) {
      e.preventDefault();
      e.stopPropagation();
      this.cerrarDrawer();
    }
  }
}
