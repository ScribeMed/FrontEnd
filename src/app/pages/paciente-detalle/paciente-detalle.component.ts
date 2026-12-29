import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PacienteService, Patient, PatientConsulta } from '../../core/paciente.service';
import { IconComponent } from '../../shared/icon.component';
import { mensajeDeError } from '../../shared/errores';
import { estadoConsultaTexto } from '../../shared/estados';

@Component({
  selector: 'app-paciente-detalle',
  standalone: true,
  imports: [RouterLink, DatePipe, IconComponent],
  template: `
    <div class="page fade-up">
      <nav class="miga">
        <a class="link" routerLink="/pacientes">
          <app-icon name="arrow_back" [size]="16" /> Pacientes
        </a>
      </nav>

      @if (loading()) {
        <div class="card center"><div class="spinner"></div><p class="muted">Cargando...</p></div>
      } @else if (error()) {
        <div class="card"><p class="error" role="alert">{{ error() }}</p></div>
      } @else if (patient()) {
        <section class="card ficha">
          <div class="ficha-cabecera">
            <div class="identidad">
              <span class="avatar-grande">
                {{ patient()!.last_name.charAt(0) }}{{ patient()!.first_name.charAt(0) }}
              </span>
              <div>
                <h2>{{ patient()!.last_name }}, {{ patient()!.first_name }}</h2>
                <div class="tags">
                  <span class="chip">
                    <app-icon name="badge" [size]="14" /> DNI {{ patient()!.dni }}
                  </span>
                  <span class="chip">
                    <app-icon name="calendar_today" [size]="14" />
                    {{ patient()!.birth_date }}
                  </span>
                  <span class="chip">
                    <app-icon name="person" [size]="14" />
                    {{ patient()!.sex === 'F' ? 'Femenino' : 'Masculino' }}
                  </span>
                  <span class="chip">
                    <app-icon name="hourglass_bottom" [size]="14" /> {{ edad() }}
                  </span>
                </div>
              </div>
            </div>
            <a
              class="btn"
              routerLink="/grabacion"
              [queryParams]="{ patient_id: patient()!.id }"
            >
              <app-icon name="mic" [size]="18" /> Nueva consulta
            </a>
          </div>
        </section>

        <section class="card">
          <h3 class="seccion-titulo">
            <app-icon name="history" [size]="20" />
            Consultas ({{ consultas().length }})
          </h3>
          @if (consultas().length === 0) {
            <p class="empty">Este paciente aún no tiene consultas.</p>
          } @else {
            <div class="table-wrap">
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
                      <td class="fecha">
                        <app-icon name="event" [size]="16" />
                        {{ c.created_at | date: 'dd/MM/yyyy HH:mm' }}
                      </td>
                      <td>
                        <span class="badge" [class]="'badge ' + c.status">
                          {{ estadoTexto(c.status) }}
                        </span>
                      </td>
                      <td class="preview">
                        {{ c.transcription ? truncar(c.transcription) : '—' }}
                      </td>
                      <td class="right">
                        <a class="link" [routerLink]="['/consultas', c.id]">Abrir →</a>
                      </td>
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
        gap: var(--sp-4);
      }
      .miga {
        font-size: var(--fs-sm);
      }
      .miga .link {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-1);
      }

      /* Ficha de identidad */
      .ficha-cabecera {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--sp-5);
        flex-wrap: wrap;
      }
      .identidad {
        display: flex;
        align-items: center;
        gap: var(--sp-4);
        min-width: 0;
      }
      .avatar-grande {
        width: 64px;
        height: 64px;
        border-radius: 50%;
        background: linear-gradient(135deg, var(--primary-600), var(--primary-800));
        color: #fff;
        font-size: var(--fs-xl);
        font-weight: 700;
        display: grid;
        place-items: center;
        text-transform: uppercase;
        flex-shrink: 0;
      }
      .identidad h2 {
        margin: 0 0 var(--sp-2);
        font-size: var(--fs-xl);
      }
      .tags {
        display: flex;
        flex-wrap: wrap;
        gap: var(--sp-2);
      }

      /* Secciones */
      .seccion-titulo {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        margin: 0 0 var(--sp-4);
        color: var(--ink-900);
      }
      .seccion-titulo .material-symbols-outlined {
        color: var(--primary-600);
      }

      .fecha {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        white-space: nowrap;
      }
      .fecha .material-symbols-outlined {
        color: var(--ink-400);
        font-size: 17px;
      }
      .preview {
        color: var(--ink-500);
        font-size: var(--fs-sm);
        max-width: 340px;
      }
      .right {
        text-align: right;
        white-space: nowrap;
      }

      .badge.transcrita {
        background: var(--primary-100);
        color: var(--primary-800);
      }
      .badge.estructurada,
      .badge.estructurando {
        background: var(--success-100);
        color: var(--success-700);
      }
      .badge.procesando,
      .badge.pendiente {
        background: var(--warning-100);
        color: var(--warning-700);
      }
      /* HU18 esc.2: estado "Error en el procesamiento" */
      .badge.error_procesamiento {
        background: var(--danger-100);
        color: var(--danger-700);
      }
      .badge.revision {
        background: var(--accent-100);
        color: var(--accent-600);
      }

      /* Móvil */
      @media (max-width: 640px) {
        .ficha-cabecera {
          align-items: stretch;
        }
        .identidad {
          align-items: flex-start;
        }
        .ficha-cabecera .btn {
          width: 100%;
        }
        .preview {
          max-width: 160px;
        }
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

  /** HU18: texto de estado literal ("Error en el procesamiento"). */
  readonly estadoTexto = estadoConsultaTexto;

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
      this.error.set(mensajeDeError(err, 'No se pudo cargar el paciente'));
    } finally {
      this.loading.set(false);
    }
  }
}
