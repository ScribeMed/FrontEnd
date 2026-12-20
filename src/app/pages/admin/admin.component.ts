import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  AccessEntry,
  AdminService,
  Metricas,
} from '../../core/admin.service';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [RouterLink, DatePipe],
  template: `
    <div class="admin">
      <header>
        <h1>⚙️ Administración</h1>
        <div class="user">
          <a class="link" routerLink="/dashboard">← Volver</a>
          <span>{{ auth.user()?.username }}</span>
          <button (click)="auth.logout()">Salir</button>
        </div>
      </header>

      <main>
        @if (loading()) {
          <p class="muted">Cargando métricas...</p>
        } @else if (error()) {
          <p class="error">{{ error() }}</p>
        } @else if (m()) {
          <!-- HU29: panel de métricas de IA -->
          <section class="grid">
            <div class="card">
              <h2>🤖 Entidades IA</h2>
              <p class="big">{{ m()!.entidades.total }}</p>
              <p class="muted">detectadas en {{ m()!.entidades.textos_analizados }} transcripciones</p>
              <ul class="etiquetas">
                @for (e of etiquetas(); track e[0]) {
                  <li><span class="tag">{{ e[0] }}</span> {{ e[1] }}</li>
                }
              </ul>
            </div>

            <div class="card">
              <h2>✏️ Ediciones del médico</h2>
              <p class="big">{{ m()!.ediciones.campos_editados }}</p>
              <p class="muted">campos modificados en {{ m()!.ediciones.auditorias }} auditorías (HU13)</p>
              <p class="muted">{{ m()!.ediciones.historias_confirmadas }} historias confirmadas (HU20/21)</p>
            </div>

            <div class="card">
              <h2>⏱️ Tiempos de procesamiento</h2>
              <p class="big">{{ m()!.tiempos.transcripcion_promedio_s ?? '—' }}s</p>
              <p class="muted">transcripción promedio ({{ m()!.tiempos.transcripcion_muestras }} muestras)</p>
              <p class="big">{{ m()!.tiempos.generacion_promedio_s ?? '—' }}s</p>
              <p class="muted">generación de historia promedio ({{ m()!.tiempos.generacion_muestras }} muestras)</p>
            </div>

            <div class="card">
              <h2>📊 Volumen</h2>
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
            <h2>🔐 Auditoría de accesos <span class="muted">(usuario / fecha / acción)</span></h2>
            @if (accesos().length === 0) {
              <p class="muted">Sin accesos registrados todavía.</p>
            } @else {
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
                      <td>{{ a.username }}</td>
                      <td>
                        <span class="badge" [class]="'badge ' + a.accion">{{ a.accion }}</span>
                      </td>
                      <td>{{ a.created_at | date: 'dd/MM/yy HH:mm:ss' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          </section>
        }
      </main>
    </div>
  `,
  styles: [
    `
      .admin {
        font-family: system-ui, sans-serif;
        min-height: 100vh;
        background: #f4f6fb;
      }
      header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 1rem 2rem;
        background: #1a5fb4;
        color: #fff;
      }
      h1 {
        margin: 0;
        font-size: 1.3rem;
      }
      .user {
        display: flex;
        gap: 1rem;
        align-items: center;
      }
      .link {
        color: #cfe3ff;
        text-decoration: none;
      }
      button {
        padding: 0.4rem 0.9rem;
        border: 0;
        border-radius: 6px;
        background: #fff;
        color: #1a5fb4;
        cursor: pointer;
      }
      main {
        max-width: 1100px;
        margin: 2rem auto;
        padding: 0 1rem;
        display: flex;
        flex-direction: column;
        gap: 1.5rem;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
        gap: 1rem;
      }
      .card {
        background: #fff;
        border-radius: 12px;
        padding: 1.4rem 1.6rem;
        box-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
      }
      h2 {
        margin-top: 0;
        color: #1a5fb4;
        font-size: 1rem;
      }
      .big {
        font-size: 2rem;
        font-weight: 700;
        margin: 0.3rem 0;
        color: #222;
      }
      .muted {
        color: #667;
        font-size: 0.85rem;
      }
      .error {
        color: #c0392b;
      }
      .etiquetas,
      .volumen {
        list-style: none;
        padding: 0;
        margin: 0.6rem 0 0;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        font-size: 0.9rem;
      }
      .tag {
        display: inline-block;
        background: #e3f2fd;
        color: #0d47a1;
        border-radius: 999px;
        padding: 0.1rem 0.55rem;
        font-size: 0.72rem;
        margin-right: 0.3rem;
      }
      table {
        width: 100%;
        border-collapse: collapse;
      }
      th,
      td {
        text-align: left;
        padding: 0.55rem 0.5rem;
        border-bottom: 1px solid #eef;
      }
      th {
        font-size: 0.72rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #667;
      }
      .badge {
        font-size: 0.72rem;
        padding: 0.2rem 0.55rem;
        border-radius: 999px;
        background: #eee;
        color: #444;
        white-space: nowrap;
      }
      .badge.login {
        background: #e8f5e9;
        color: #1b5e20;
      }
      .badge.login_fallido {
        background: #fdecea;
        color: #b71c1c;
      }
      .badge.registro {
        background: #e3f2fd;
        color: #0d47a1;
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
