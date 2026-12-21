import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Consulta, ConsultaService } from '../../core/consulta.service';
import { PacienteService, Patient } from '../../core/paciente.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, DatePipe],
  template: `
    <div class="dash">
      <header>
        <h1>ScribeMed</h1>
        <div class="user">
          <span>{{ auth.user()?.username }} ({{ auth.user()?.role }})</span>
          <button (click)="auth.logout()">Salir</button>
        </div>
      </header>

      <main>
        <section class="acciones">
          <a class="card accion principal" routerLink="/grabacion">
            <span class="icono">🎙️</span>
            <span class="titulo">Nueva consulta</span>
            <span class="desc">Grabar, transcribir y generar la historia clínica</span>
          </a>
          <a class="card accion" routerLink="/pacientes">
            <span class="icono">👥</span>
            <span class="titulo">Pacientes</span>
            <span class="desc">Buscar y ver el historial de cada paciente</span>
          </a>
          @if (auth.user()?.role === 'admin') {
            <a class="card accion" routerLink="/admin">
              <span class="icono">⚙️</span>
              <span class="titulo">Administración</span>
              <span class="desc">Métricas de IA y auditoría de accesos</span>
            </a>
          }
        </section>

        <section class="card lista">
          <h2>Últimas consultas <span class="muted">(agrupadas por paciente)</span></h2>
          @if (loading()) {
            <p class="muted">Cargando...</p>
          } @else if (error()) {
            <p class="error">{{ error() }}</p>
          } @else if (consultas().length === 0) {
            <p class="muted">Todavía no hay consultas. Empieza con una nueva.</p>
          } @else {
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Fecha</th>
                  <th>Estado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (g of grupos(); track g.patientId) {
                  <tr class="grupo">
                    <td colspan="4">
                      👤 <strong>{{ g.nombre }}</strong>
                      <span class="grupo-count">
                        {{ g.consultas.length }}
                        {{ g.consultas.length === 1 ? 'consulta' : 'consultas' }}
                      </span>
                      <a class="link" [routerLink]="['/pacientes', g.patientId]">
                        Ver ficha →
                      </a>
                    </td>
                  </tr>
                  @for (c of g.consultas; track c.id) {
                    <tr>
                      <td>{{ c.id }}</td>
                      <td>{{ c.created_at | date: 'dd/MM HH:mm' }}</td>
                      <td>
                        <span class="badge" [class]="'badge ' + c.status">{{ c.status }}</span>
                      </td>
                      <td>
                        <a class="link" [routerLink]="['/consultas', c.id]">Abrir →</a>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          }
        </section>
      </main>
    </div>
  `,
  styles: [
    `
      .dash {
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
      button {
        padding: 0.4rem 0.9rem;
        border: 0;
        border-radius: 6px;
        background: #fff;
        color: #1a5fb4;
        cursor: pointer;
      }
      main {
        max-width: 1000px;
        margin: 2rem auto;
        padding: 0 1rem;
        display: flex;
        flex-direction: column;
        gap: 1.5rem;
      }
      .acciones {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
        gap: 1rem;
      }
      .card {
        background: #fff;
        border-radius: 12px;
        padding: 1.5rem 2rem;
        box-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
      }
      .accion {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        text-decoration: none;
        color: inherit;
        border: 2px solid transparent;
        transition: border-color 0.15s;
      }
      .accion:hover {
        border-color: #1a5fb4;
      }
      .accion.principal {
        background: #1a5fb4;
        color: #fff;
      }
      .accion.principal .desc {
        color: #cfe3ff;
      }
      .icono {
        font-size: 1.8rem;
      }
      .titulo {
        font-size: 1.1rem;
        font-weight: 700;
      }
      .desc {
        font-size: 0.85rem;
        color: #667;
      }
      h2 {
        margin-top: 0;
        color: #1a5fb4;
        font-size: 1.05rem;
      }
      table {
        width: 100%;
        border-collapse: collapse;
      }
      th,
      td {
        text-align: left;
        padding: 0.6rem 0.5rem;
        border-bottom: 1px solid #eef;
      }
      th {
        font-size: 0.72rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #667;
      }
      tr.grupo td {
        background: #eef3fb;
        border-bottom: 1px solid #dce6f5;
        padding-top: 0.75rem;
      }
      .grupo-count {
        display: inline-block;
        margin: 0 0.75rem;
        font-size: 0.72rem;
        background: #dce6f5;
        color: #174e94;
        padding: 0.15rem 0.55rem;
        border-radius: 999px;
        font-weight: 600;
      }
      .badge {
        font-size: 0.72rem;
        padding: 0.2rem 0.55rem;
        border-radius: 999px;
        background: #eee;
        color: #444;
        white-space: nowrap;
      }
      .badge.transcrita {
        background: #e3f2fd;
        color: #0d47a1;
      }
      .badge.estructurada,
      .badge.estructurando {
        background: #e8f5e9;
        color: #1b5e20;
      }
      .badge.procesando {
        background: #fff3e0;
        color: #e65100;
      }
      .link {
        color: #1a5fb4;
        text-decoration: none;
        white-space: nowrap;
      }
      .link:hover {
        text-decoration: underline;
      }
      .muted {
        color: #667;
      }
      .error {
        color: #c0392b;
      }
    `,
  ],
})
export class DashboardComponent {
  readonly auth = inject(AuthService);
  private readonly consultaService = inject(ConsultaService);
  private readonly pacienteService = inject(PacienteService);

  readonly consultas = signal<Consulta[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  private readonly pacientes = signal<Map<number, Patient>>(new Map());

  constructor() {
    void this.load();
  }

  nombrePaciente(patientId: number): string {
    const p = this.pacientes().get(patientId);
    return p ? `${p.last_name}, ${p.first_name}` : `#${patientId}`;
  }

  /** Consultas agrupadas por paciente (mas reciente primero). */
  readonly grupos = computed(() => {
    const mapa = new Map<
      number,
      { patientId: number; nombre: string; consultas: Consulta[] }
    >();
    for (const c of this.consultas()) {
      let g = mapa.get(c.patient_id);
      if (!g) {
        g = {
          patientId: c.patient_id,
          nombre: this.nombrePaciente(c.patient_id),
          consultas: [],
        };
        mapa.set(c.patient_id, g);
      }
      g.consultas.push(c);
    }
    return [...mapa.values()];
  });

  private async load(): Promise<void> {
    try {
      const pacientes = await this.pacienteService.list();
      this.pacientes.set(new Map(pacientes.map((p) => [p.id, p])));

      const consultas = await this.consultaService.list();
      this.consultas.set(consultas.slice(0, 8));
    } catch (err: any) {
      this.error.set(err?.error?.detail ?? 'No se pudo cargar el panel');
    } finally {
      this.loading.set(false);
    }
  }
}
