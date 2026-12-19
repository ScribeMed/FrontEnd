import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { PacienteService, Patient } from '../../core/paciente.service';

@Component({
  selector: 'app-pacientes',
  standalone: true,
  imports: [RouterLink, FormsModule],
  template: `
    <div class="page">
      <header>
        <h1>ScribeMed — Pacientes</h1>
        <nav>
          <a routerLink="/dashboard">Panel</a>
          <a routerLink="/grabacion" class="cta">🎙️ Nueva consulta</a>
        </nav>
      </header>

      <main>
        <section class="card">
          <div class="toolbar">
            <input
              type="search"
              placeholder="Buscar por nombre, apellido o DNI..."
              [ngModel]="query()"
              (ngModelChange)="query.set($event)"
            />
            <span class="count">{{ filtered().length }} paciente(s)</span>
          </div>

          @if (loading()) {
            <div class="center"><div class="spinner"></div><p>Cargando...</p></div>
          } @else if (error()) {
            <p class="error">{{ error() }}</p>
          } @else if (filtered().length === 0) {
            <p class="empty">
              @if (query()) {
                Sin resultados para "{{ query() }}"
              } @else {
                Aun no hay pacientes registrados.
              }
            </p>
          } @else {
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>DNI</th>
                  <th>Fecha nac.</th>
                  <th>Sexo</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (p of filtered(); track p.id) {
                  <tr>
                    <td>{{ p.last_name }}, {{ p.first_name }}</td>
                    <td class="mono">{{ p.dni }}</td>
                    <td>{{ p.birth_date }}</td>
                    <td>{{ p.sex === 'F' ? 'F' : 'M' }}</td>
                    <td>
                      <a class="link" [routerLink]="['/pacientes', p.id]">Ver historial →</a>
                    </td>
                  </tr>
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
        align-items: center;
      }
      nav a {
        color: #fff;
        text-decoration: none;
        font-size: 0.9rem;
      }
      nav .cta {
        background: #fff;
        color: #1a5fb4;
        padding: 0.4rem 0.9rem;
        border-radius: 6px;
      }
      main {
        max-width: 960px;
        margin: 2rem auto;
        padding: 0 1rem;
      }
      .card {
        background: #fff;
        border-radius: 12px;
        padding: 1.5rem 2rem;
        box-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
      }
      .toolbar {
        display: flex;
        gap: 1rem;
        align-items: center;
        margin-bottom: 1rem;
      }
      input {
        flex: 1;
        padding: 0.7rem 0.9rem;
        border: 1px solid #ccd;
        border-radius: 8px;
        font-size: 0.95rem;
      }
      .count {
        color: #667;
        font-size: 0.85rem;
        white-space: nowrap;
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
      }
      th {
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #667;
      }
      .mono {
        font-family: ui-monospace, monospace;
      }
      .link {
        color: #1a5fb4;
        text-decoration: none;
        font-size: 0.9rem;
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
        padding: 2rem 0;
      }
    `,
  ],
})
export class PacientesComponent {
  private readonly pacientes = inject(PacienteService);

  readonly query = signal('');
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  private all = signal<Patient[]>([]);

  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const list = this.all();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.first_name.toLowerCase().includes(q) ||
        p.last_name.toLowerCase().includes(q) ||
        p.dni.includes(q)
    );
  });

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.all.set(await this.pacientes.list());
    } catch (err: any) {
      this.error.set(err?.error?.detail ?? 'No se pudo cargar la lista de pacientes');
    } finally {
      this.loading.set(false);
    }
  }
}
