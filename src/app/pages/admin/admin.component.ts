import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  AccessEntry,
  AdminService,
  Metricas,
} from '../../core/admin.service';
import { AuthService } from '../../core/auth.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [RouterLink, DatePipe, IconComponent],
  template: `
    <div class="page fade-up">
      <div class="page-head">
        <p class="muted">
          Métricas del asistente de IA y registro de accesos al sistema
        </p>
        <a class="btn btn-ghost" routerLink="/dashboard">
          <app-icon name="arrow_back" [size]="18" /> Volver al panel
        </a>
      </div>

      @if (loading()) {
        <div class="card center"><div class="spinner"></div><p class="muted">Cargando métricas...</p></div>
      } @else if (error()) {
        <div class="card"><p class="error">{{ error() }}</p></div>
      } @else if (m()) {
        <!-- HU29: panel de métricas de IA -->
        <section class="grid">
          <div class="card metrica">
            <span class="metrica-icono"><app-icon name="psychology" [size]="24" /></span>
            <h2>Entidades IA</h2>
            <p class="big">{{ m()!.entidades.total }}</p>
            <p class="muted">detectadas en {{ m()!.entidades.textos_analizados }} transcripciones</p>
            <ul class="etiquetas">
              @for (e of etiquetas(); track e[0]) {
                <li><span class="tag">{{ e[0] }}</span> {{ e[1] }}</li>
              }
            </ul>
          </div>

          <div class="card metrica">
            <span class="metrica-icono"><app-icon name="edit_note" [size]="24" /></span>
            <h2>Ediciones del médico</h2>
            <p class="big">{{ m()!.ediciones.campos_editados }}</p>
            <p class="muted">campos modificados en {{ m()!.ediciones.auditorias }} auditorías (HU13)</p>
            <p class="muted">{{ m()!.ediciones.historias_confirmadas }} historias confirmadas (HU20/21)</p>
          </div>

          <div class="card metrica">
            <span class="metrica-icono"><app-icon name="timer" [size]="24" /></span>
            <h2>Tiempos de procesamiento</h2>
            <p class="big">{{ m()!.tiempos.transcripcion_promedio_s ?? '—' }}s</p>
            <p class="muted">transcripción promedio ({{ m()!.tiempos.transcripcion_muestras }} muestras)</p>
            <p class="big">{{ m()!.tiempos.generacion_promedio_s ?? '—' }}s</p>
            <p class="muted">generación de historia promedio ({{ m()!.tiempos.generacion_muestras }} muestras)</p>
          </div>

          <div class="card metrica">
            <span class="metrica-icono"><app-icon name="bar_chart" [size]="24" /></span>
            <h2>Volumen</h2>
            <ul class="volumen">
              <li><strong>{{ m()!.volumen.consultas }}</strong> consultas</li>
              <li><strong>{{ m()!.volumen.historias }}</strong> historias</li>
              <li><strong>{{ m()!.volumen.pacientes }}</strong> pacientes</li>
              <li><strong>{{ m()!.volumen.usuarios }}</strong> usuarios</li>
            </ul>
          </div>
        </section>

        <!-- HU24: auditoria de accesos -->
        <section class="card lista">
          <h2 class="lista-titulo">
            <app-icon name="shield" [size]="20" />
            Auditoría de accesos
            <span class="muted">(usuario / fecha / acción)</span>
          </h2>
          @if (accesos().length === 0) {
            <p class="muted">Sin accesos registrados todavía.</p>
          } @else {
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Usuario</th>
                    <th>Acción</th>
                    <th>Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  @for (a of accesos(); track a.id) {
                    <tr>
                      <td>
                        <span class="usuario">
                          <span class="ini">{{ a.username.charAt(0) }}</span>
                          <strong>{{ a.username }}</strong>
                        </span>
                      </td>
                      <td>
                        <span class="badge" [class]="'badge ' + a.accion">{{ a.accion }}</span>
                      </td>
                      <td class="mono">{{ a.created_at | date: 'dd/MM/yy HH:mm:ss' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      }
    </div>
  `,
  styles: [
    `
      .page {
        display: flex;
        flex-direction: column;
        gap: var(--sp-5);
      }
      .page-head {
        margin-bottom: 0;
      }
      .page-head p {
        margin: 0;
      }

      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
        gap: var(--sp-4);
      }
      .metrica {
        display: flex;
        flex-direction: column;
        gap: var(--sp-1);
      }
      .metrica-icono {
        display: grid;
        place-items: center;
        width: 46px;
        height: 46px;
        border-radius: var(--r-sm);
        background: var(--primary-50);
        color: var(--primary-700);
        margin-bottom: var(--sp-2);
      }
      .metrica h2 {
        margin: 0;
        font-size: var(--fs-md);
        color: var(--ink-700);
        font-weight: 600;
      }
      .big {
        font-size: 2rem;
        font-weight: 800;
        margin: var(--sp-1) 0;
        color: var(--ink-900);
        letter-spacing: -0.02em;
        line-height: 1.1;
      }

      .lista-titulo {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        margin: 0 0 var(--sp-4);
        font-size: var(--fs-lg);
      }
      .lista-titulo .material-symbols-outlined {
        color: var(--primary-600);
      }
      .lista-titulo .muted {
        font-weight: 400;
        font-size: var(--fs-sm);
      }

      .etiquetas,
      .volumen {
        list-style: none;
        padding: 0;
        margin: var(--sp-2) 0 0;
        display: flex;
        flex-direction: column;
        gap: var(--sp-2);
        font-size: var(--fs-sm);
      }
      .tag {
        display: inline-block;
        background: var(--primary-100);
        color: var(--primary-800);
        border-radius: var(--r-pill);
        padding: 0.1rem 0.55rem;
        font-size: var(--fs-xs);
        font-weight: 600;
        margin-right: var(--sp-1);
      }
      .volumen li {
        display: flex;
        align-items: baseline;
        gap: var(--sp-2);
        color: var(--ink-500);
      }
      .volumen strong {
        color: var(--ink-900);
        font-size: var(--fs-lg);
      }

      .usuario {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-2);
      }
      .ini {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: var(--primary-100);
        color: var(--primary-800);
        font-size: var(--fs-xs);
        font-weight: 700;
        display: grid;
        place-items: center;
        text-transform: uppercase;
      }

      .badge.login {
        background: var(--success-100);
        color: var(--success-700);
      }
      .badge.login_fallido {
        background: var(--danger-100);
        color: var(--danger-700);
      }
      .badge.registro {
        background: var(--primary-100);
        color: var(--primary-800);
      }
    `,
  ],
})
export class AdminComponent {
  readonly auth = inject(AuthService);
  private readonly adminService = inject(AdminService);

  readonly m = signal<Metricas | null>(null);
  readonly accesos = signal<AccessEntry[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  etiquetas(): [string, number][] {
    return Object.entries(this.m()?.entidades.por_etiqueta ?? {});
  }

  private async load(): Promise<void> {
    try {
      const [metricas, accesos] = await Promise.all([
        this.adminService.metricas(),
        this.adminService.accessLog(),
      ]);
      this.m.set(metricas);
      this.accesos.set(accesos);
    } catch (err: any) {
      this.error.set(
        err?.error?.detail ?? 'No se pudo cargar el panel de administración'
      );
    } finally {
      this.loading.set(false);
    }
  }
}
