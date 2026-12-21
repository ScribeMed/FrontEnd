import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PacienteService, Patient, PatientConsulta } from '../../core/paciente.service';

@Component({
  selector: 'app-paciente-detalle',
  standalone: true,
  imports: [RouterLink, DatePipe],
  template: `
    <div class="page">
      <header>
        <h1>ScribeMed — Historial del paciente</h1>
        <nav>
          <a routerLink="/pacientes">← Pacientes</a>
          <a routerLink="/dashboard">Panel</a>
        </nav>
      </header>

      <main>
        @if (loading()) {
          <div class="card center"><div class="spinner"></div><p>Cargando...</p></div>
        } @else if (error()) {
          <div class="card"><p class="error">{{ error() }}</p></div>
        } @else if (patient()) {
          <section class="card">
            <div class="ficha-cabecera">
              <h2>{{ patient()!.last_name }}, {{ patient()!.first_name }}</h2>
              <a
                class="btn-nueva"
                routerLink="/grabacion"
                [queryParams]="{ patient_id: patient()!.id }"
              >
                🎙️ Nueva consulta
              </a>
            </div>
            <div class="datos">
              <div><span class="etiqueta">DNI</span><p>{{ patient()!.dni }}</p></div>
              <div>
                <span class="etiqueta">Fecha de nacimiento</span>
                <p>{{ patient()!.birth_date }}</p>
              </div>
              <div>
                <span class="etiqueta">Sexo</span>
                <p>{{ patient()!.sex === 'F' ? 'Femenino' : 'Masculino' }}</p>
              </div>
              <div>
                <span class="etiqueta">Edad</span>
                <p>{{ edad() }}</p>
              </div>
            </div>
          </section>

          <section class="card">
            <h3>Consultas ({{ consultas().length }})</h3>
            @if (consultas().length === 0) {
              <p class="empty">Este paciente aun no tiene consultas.</p>
            } @else {
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Estado</th>
                    <th>Transcripción</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of consultas(); track c.id) {
                    <tr>
                      <td>{{ c.created_at | date: 'dd/MM/yyyy HH:mm' }}</td>
                      <td>
                        <span class="badge" [class]="'badge ' + c.status">
                          {{ c.status }}
                        </span>
                      </td>
                      <td class="preview">
                        {{ c.transcription ? truncar(c.transcription) : '—' }}
                      </td>
                      <td>
                        <a class="link" [routerLink]="['/consultas', c.id]">Abrir →</a>
                      </td>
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
      .page {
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
        font-size: 1.2rem;
      }
      nav {
        display: flex;
        gap: 1rem;
      }
      nav a {
        color: #fff;
        text-decoration: none;
        font-size: 0.9rem;
      }
      main {
        max-width: 960px;
        margin: 2rem auto;
        padding: 0 1rem;
        display: flex;
        flex-direction: column;
        gap: 1.5rem;
      }
      .card {
        background: #fff;
        border-radius: 12px;
        padding: 1.5rem 2rem;
        box-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
      }
      h2 {
        margin-top: 0;
        color: #1a5fb4;
      }
      .ficha-cabecera {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1rem;
        flex-wrap: wrap;
        margin-bottom: 1rem;
      }
      .btn-nueva {
        background: #1a5fb4;
        color: #fff;
        padding: 0.55rem 1.1rem;
        border-radius: 8px;
        text-decoration: none;
        font-size: 0.9rem;
        white-space: nowrap;
      }
      .btn-nueva:hover {
        background: #174e94;
      }
      h3 {
        margin-top: 0;
        color: #334;
      }
      .datos {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
        gap: 1rem;
      }
      .etiqueta {
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #1a5fb4;
      }
      .datos p {
        margin: 0.2rem 0 0;
        font-size: 1rem;
      }
      table {
        width: 100%;
        border-collapse: collapse;
      }
      th,
      td {
        text-align: left;
        padding: 0.7rem 0.5rem;
        border-bottom: 1px solid #eef;
        vertical-align: top;
      }
      th {
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #667;
      }
      .preview {
        color: #556;
        font-size: 0.88rem;
        max-width: 340px;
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
      .center {
        text-align: center;
        color: #667;
      }
      .spinner {
        width: 40px;
        height: 40px;
        margin: 1rem auto;
        border: 4px solid #dde;
        border-top-color: #1a5fb4;
        border-radius: 50%;
        animation: spin 0.9s linear infinite;
      }
      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }
      .error {
        color: #c0392b;
        text-align: center;
      }
      .empty {
        color: #667;
        text-align: center;
        padding: 1.5rem 0;
      }
    `,
  ],
})
export class PacienteDetalleComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly pacientes = inject(PacienteService);

  readonly patient = signal<Patient | null>(null);
  readonly consultas = signal<PatientConsulta[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    void this.load(Number(this.route.snapshot.paramMap.get('id')));
  }

  edad(): string {
    const p = this.patient();
    if (!p) return '—';
    const nacimiento = new Date(p.birth_date);
    const hoy = new Date();
    let anios = hoy.getFullYear() - nacimiento.getFullYear();
    const m = hoy.getMonth() - nacimiento.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nacimiento.getDate())) anios--;
    return `${anios} años`;
  }

  truncar(texto: string, max = 70): string {
    return texto.length > max ? texto.slice(0, max) + '…' : texto;
  }

  private async load(id: number): Promise<void> {
    try {
      const [patient, consultas] = await Promise.all([
        this.pacientes.get(id),
        this.pacientes.consultas(id),
      ]);
      this.patient.set(patient);
      this.consultas.set(consultas);
    } catch (err: any) {
      this.error.set(err?.error?.detail ?? 'No se pudo cargar el paciente');
    } finally {
      this.loading.set(false);
    }
  }
}
