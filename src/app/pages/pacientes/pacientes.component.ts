import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { PacienteService, Patient } from '../../core/paciente.service';
import { IconComponent } from '../../shared/icon.component';
import { mensajeDeError } from '../../shared/errores';
import { PAGE_SIZE } from '../../shared/paginacion';

@Component({
  selector: 'app-pacientes',
  standalone: true,
  imports: [RouterLink, FormsModule, IconComponent],
  template: `
    <div class="page fade-up">
      <div class="page-head">
        <h1>Historial de Consultas</h1>
        <p class="muted">
          Busca por nombre, apellido o DNI y abre el historial completo del paciente
        </p>
        <a class="btn" routerLink="/grabacion">
          <app-icon name="mic" [size]="18" /> Nueva consulta
        </a>
      </div>

      <section class="card">
        <div class="toolbar">
          <span class="search-icon">
            <app-icon name="search" [size]="20" />
          </span>
          <input
            type="search"
            placeholder="Buscar por nombre, apellido o DNI..."
            aria-label="Buscar pacientes"
            [ngModel]="query()"
            (ngModelChange)="query.set($event)"
            (keyup.enter)="buscar()"
          />
          <span class="count">
            <strong>{{ filtered().length }}</strong>
            paciente(s)
          </span>
        </div>

        @if (loading()) {
          <div class="center"><div class="spinner"></div><p class="muted">Cargando...</p></div>
        } @else if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        } @else if (filtered().length === 0) {
          <p class="empty">
            @if (query()) {
              No se encontraron consultas previas para el criterio de búsqueda ingresado
            } @else {
              Aún no hay pacientes registrados.
            }
          </p>
          @if (query()) {
            <!-- M4 (UX): se conserva el literal de tesis y se aclara el criterio -->
            <p class="muted criterio">Ningún paciente coincide con «{{ query() }}»</p>
          }
        } @else {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Paciente</th>
                  <th>DNI</th>
                  <th>Fecha nac.</th>
                  <th>Sexo</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (p of paginados(); track p.id) {
                  <tr>
                    <td>
                      <span class="persona">
                        <span class="ini">{{ p.last_name.charAt(0) }}{{ p.first_name.charAt(0) }}</span>
                        <span>
                          <strong>{{ p.last_name }}, {{ p.first_name }}</strong>
                        </span>
                      </span>
                    </td>
                    <td class="mono">{{ p.dni }}</td>
                    <td>{{ p.birth_date }}</td>
                    <td>
                      <span class="badge">{{ p.sex === 'F' ? 'F' : 'M' }}</span>
                    </td>
                    <td class="right">
                      <a class="link" [routerLink]="['/pacientes', p.id]">Ver historial →</a>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (filtered().length > paginados().length) {
            <!-- M6 (UX): paginacion en bloques de 50 -->
            <div class="paginacion">
              <span class="muted">
                Mostrando {{ paginados().length }} de {{ filtered().length }} pacientes
              </span>
              <button class="btn btn-ghost" (click)="mostrarMas()">Mostrar más</button>
            </div>
          }
        }
      </section>
    </div>
  `,
  styles: [
    `
      .page-head {
        margin-bottom: var(--sp-4);
      }
      .page-head h1 {
        margin: 0 0 var(--sp-2);
      }
      .page-head p {
        margin: 0;
        max-width: 52ch;
      }

      .toolbar {
        display: flex;
        gap: var(--sp-3);
        align-items: center;
        margin-bottom: var(--sp-4);
        position: relative;
      }
      .search-icon {
        position: absolute;
        left: 0.75rem;
        display: grid;
        place-items: center;
        color: var(--ink-400);
        pointer-events: none;
      }
      .toolbar input {
        flex: 1;
        padding-left: 2.5rem;
        min-width: 0;
      }
      .count {
        color: var(--ink-500);
        font-size: var(--fs-sm);
        white-space: nowrap;
      }
      .count strong {
        color: var(--ink-900);
        font-size: var(--fs-lg);
      }

      .persona {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-3);
      }
      .ini {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        background: var(--primary-100);
        color: var(--primary-800);
        font-size: var(--fs-xs);
        font-weight: 700;
        display: grid;
        place-items: center;
        text-transform: uppercase;
        flex-shrink: 0;
      }
      .right {
        text-align: right;
        white-space: nowrap;
      }

      /* M4/M6 (UX): criterio de busqueda vacio y paginacion */
      .criterio {
        margin-top: var(--sp-2);
      }
      .paginacion {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--sp-3);
        margin-top: var(--sp-3);
        flex-wrap: wrap;
        font-size: var(--fs-sm);
      }

      /* Móvil: la barra de búsqueda se apila */
      @media (max-width: 640px) {
        .toolbar {
          flex-wrap: wrap;
        }
        .toolbar input {
          flex-basis: 100%;
        }
        .count {
          margin-left: auto;
        }
        .page-head .btn {
          width: 100%;
        }
      }
    `,
  ],
})
export class PacientesComponent {
  private readonly pacientes = inject(PacienteService);
  private readonly router = inject(Router);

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

  /** M6 (UX): la tabla se pagina en bloques de 50; lo mas reciente primero.
   *  El backend ya devuelve id descendente, por lo que invertir la lista
   *  dejaba los pacientes mas antiguos arriba. */
  readonly pageSize = PAGE_SIZE;
  readonly visible = signal(this.pageSize);
  readonly paginados = computed(() =>
    this.filtered().slice(0, this.visible())
  );

  mostrarMas(): void {
    this.visible.update((v) => v + this.pageSize);
  }

  constructor() {
    void this.load();
  }

  /** HU14 (H3): Enter confirma la búsqueda; con coincidencia única abre la
   *  ficha con la tabla de consultas del paciente; sin coincidencias se
   *  conserva el literal de "sin resultados". */
  buscar(): void {
    const q = this.query().trim();
    this.query.set(q);
    if (!q) return;
    const coincidencias = this.filtered();
    if (coincidencias.length === 1) {
      void this.router.navigate(['/pacientes', coincidencias[0].id]);
    }
  }

  private async load(): Promise<void> {
    try {
      this.all.set(await this.pacientes.list());
    } catch (err: any) {
      this.error.set(mensajeDeError(err, 'No se pudo cargar la lista de pacientes'));
    } finally {
      this.loading.set(false);
    }
  }
}
