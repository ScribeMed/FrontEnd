import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Consulta, ConsultaService } from '../../core/consulta.service';
import { PacienteService, Patient } from '../../core/paciente.service';
import { IconComponent } from '../../shared/icon.component';
import { mensajeDeError } from '../../shared/errores';
import { estadoConsultaTexto } from '../../shared/estados';
import { MSG_HISTORIA_GUARDADA } from '../../shared/mensajes';
import { eliminarPendiente, leerPendientes, PendienteLocal } from '../../shared/pendientes';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, DatePipe, IconComponent],
  template: `
    <div class="page fade-up">
      <div class="page-head">
        <div>
          <p class="muted bienvenido">
            Bienvenido, <strong>{{ auth.user()?.username }}</strong> ·
            {{ auth.user()?.role === 'admin' ? 'Administrador' : 'Profesional de salud' }}
          </p>
        </div>
        <!-- G6: sin boton duplicado de "Nueva consulta" (sidebar + tarjeta principal) -->
      </div>

      @if (avisoPermiso()) {
        <p class="aviso aviso-icono">
          <app-icon name="lock" [size]="18" [fill]="true" />
          {{ avisoPermiso() }}
        </p>
      }

      <!-- HU27: registro pendiente de sincronizacion (EP-03) -->
      @if (pendientes().length > 0) {
        <div class="aviso aviso-icono aviso-sinc">
          <app-icon name="sync" [size]="18" [fill]="true" />
          <span>Registro pendiente de sincronización</span>
          <button class="btn btn-ia" [disabled]="syncing()" (click)="sincronizar()">
            {{ syncing() ? 'Sincronizando...' : 'Sincronizar' }}
          </button>
        </div>
      }
      @if (syncMsg()) {
        <p class="ok">{{ syncMsg() }}</p>
      }
      @if (syncError()) {
        <p class="error" role="alert">{{ syncError() }}</p>
      }

      <section class="acciones">
        <a class="card accion principal" routerLink="/grabacion">
          <span class="icono"><app-icon name="mic" [size]="30" [fill]="true" /></span>
          <span class="titulo">Nueva consulta</span>
          <span class="desc">Grabar, transcribir y generar la historia clínica</span>
          <span class="go"><app-icon name="arrow_forward" [size]="20" /></span>
        </a>
        <a class="card accion" routerLink="/pacientes">
          <span class="icono"><app-icon name="group" [size]="30" /></span>
          <span class="titulo">Pacientes</span>
          <span class="desc">Buscar y ver el historial de cada paciente</span>
          <span class="go"><app-icon name="arrow_forward" [size]="20" /></span>
        </a>
      </section>

      <section class="card lista">
        <div class="lista-head">
          <h2>Últimas consultas <span class="muted">(agrupadas por paciente)</span></h2>
        </div>
        @if (loading()) {
          <div class="center"><div class="spinner"></div><p class="muted">Cargando...</p></div>
        } @else if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        } @else if (consultas().length === 0) {
          <p class="empty">Todavía no hay consultas. Empieza con una nueva.</p>
        } @else {
          <div class="table-wrap">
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
                      <span class="grupo-nombre">
                        <app-icon name="person" [size]="17" [fill]="true" />
                        <strong>{{ g.nombre }}</strong>
                      </span>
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
                      <td class="mono">#{{ c.id }}</td>
                      <td>{{ c.created_at | date: 'dd/MM HH:mm' }}</td>
                      <td>
                        <span class="badge" [class]="'badge ' + c.status">{{ estadoTexto(c.status) }}</span>
                      </td>
                      <td class="right">
                        <a class="link" [routerLink]="['/consultas', c.id]">Abrir →</a>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
          @if (ocultas() > 0) {
            <!-- El panel resume las 8 ultimas; el resto vive en el historial -->
            <div class="lista-pie">
              <a class="link" routerLink="/pacientes">
                Ver todas las consultas →
              </a>
            </div>
          }
        }
      </section>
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
      .page-head h1 {
        margin: 0;
      }
      .bienvenido {
        margin: var(--sp-1) 0 0;
        font-size: var(--fs-md);
      }
      .bienvenido strong {
        color: var(--ink-900);
      }

      /* Acciones rápidas */
      .acciones {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
        gap: var(--sp-4);
      }
      .accion {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: var(--sp-1);
        text-decoration: none;
        color: inherit;
        border: 1px solid var(--line-soft);
        transition:
          transform 0.15s var(--ease),
          box-shadow 0.15s var(--ease),
          border-color 0.15s var(--ease);
        overflow: hidden;
      }
      .accion:hover {
        transform: translateY(-2px);
        box-shadow: var(--shadow-2);
        border-color: var(--primary-200);
      }
      .accion .icono {
        display: grid;
        place-items: center;
        width: 52px;
        height: 52px;
        border-radius: var(--r-md);
        background: var(--primary-50);
        color: var(--primary-700);
        margin-bottom: var(--sp-2);
      }
      .accion.principal {
        background: linear-gradient(135deg, var(--primary-700) 0%, var(--primary-800) 100%);
        border-color: transparent;
        color: #fff;
      }
      .accion.principal .icono {
        background: rgba(255, 255, 255, 0.16);
        color: #fff;
      }
      .accion.principal .desc {
        color: #cfe3ff;
      }
      .accion.principal:hover {
        box-shadow: var(--shadow-3);
        border-color: transparent;
      }
      .accion .titulo {
        font-size: var(--fs-lg);
        font-weight: 700;
      }
      .accion .desc {
        font-size: var(--fs-sm);
        color: var(--ink-500);
      }
      .accion .go {
        position: absolute;
        top: var(--sp-4);
        right: var(--sp-4);
        opacity: 0.5;
        transition:
          opacity 0.15s var(--ease),
          transform 0.15s var(--ease);
      }
      .accion:hover .go {
        opacity: 1;
        transform: translateX(3px);
      }
      .accion.principal .go {
        opacity: 0.8;
      }

      /* Lista */
      .lista-head h2 {
        margin: 0 0 var(--sp-4);
        font-size: var(--fs-lg);
      }
      .lista-head .muted {
        font-weight: 400;
        font-size: var(--fs-sm);
      }
      .lista-pie {
        display: flex;
        justify-content: flex-end;
        margin-top: var(--sp-3);
      }

      tr.grupo td {
        background: var(--primary-50);
        border-bottom: 1px solid var(--primary-100);
        padding-top: var(--sp-4);
        padding-bottom: var(--sp-3);
      }
      tr.grupo:hover td {
        background: var(--primary-50);
      }
      .grupo-nombre {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-2);
        color: var(--primary-800);
        margin-right: var(--sp-3);
      }
      .grupo-nombre .material-symbols-outlined {
        color: var(--primary-600);
      }
      .grupo-count {
        display: inline-block;
        margin: 0 var(--sp-3);
        font-size: var(--fs-xs);
        background: var(--primary-100);
        color: var(--primary-800);
        padding: 0.15rem 0.55rem;
        border-radius: var(--r-pill);
        font-weight: 600;
      }
      .right {
        text-align: right;
      }

      /* Estados de consulta */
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
        .page-head .btn {
          width: 100%;
        }
      }
    `,
  ],
})
export class DashboardComponent {
  readonly auth = inject(AuthService);
  private readonly consultaService = inject(ConsultaService);
  private readonly pacienteService = inject(PacienteService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly consultas = signal<Consulta[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  /** HU23: motivo visible cuando el guard redirige desde /admin. */
  readonly avisoPermiso = signal<string | null>(null);

  // HU27: registros guardados sin red que esperan sincronizacion (EP-03)
  readonly pendientes = signal<PendienteLocal[]>([]);
  readonly syncing = signal(false);
  readonly syncMsg = signal<string | null>(null);
  readonly syncError = signal<string | null>(null);

  private readonly pacientes = signal<Map<number, Patient>>(new Map());

  /** HU18: texto de estado literal ("Error en el procesamiento"). */
  readonly estadoTexto = estadoConsultaTexto;

  constructor() {
    void this.load();
    this.cargarPendientes();
    // HU23: el guard redirige a aqui con ?aviso=permisos; se muestra el
    // literal de la tesis y se limpia la URL.
    this.route.queryParamMap.subscribe((params) => {
      if (params.get('aviso') === 'permisos') {
        this.avisoPermiso.set(
          'No cuenta con permisos para realizar esta acción'
        );
        void this.router.navigate(['/dashboard'], { replaceUrl: true });
      }
    });
  }

  /** HU27: lee los pendientes locales (claves scribemed_pendiente_*). */
  private cargarPendientes(): void {
    this.pendientes.set(leerPendientes());
  }

  /** HU27: reenvia los pendientes a la base de datos. */
  async sincronizar(): Promise<void> {
    this.syncing.set(true);
    this.syncError.set(null);
    this.syncMsg.set(null);
    let fallos = 0;
    for (const p of [...this.pendientes()]) {
      try {
        await this.consultaService.confirmarHistoria(
          p.historia_id,
          p.secciones_revisadas
        );
        eliminarPendiente(p.historia_id);
      } catch {
        fallos++;
      }
    }
    this.cargarPendientes();
    this.syncing.set(false);
    if (fallos > 0) {
      this.syncError.set(
        'No fue posible sincronizar el registro pendiente, intente más tarde'
      );
    } else {
      // misma operacion que HU12: se confirmo la historia en el servidor
      this.syncMsg.set(MSG_HISTORIA_GUARDADA);
    }
  }

  nombrePaciente(patientId: number): string {
    const p = this.pacientes().get(patientId);
    return p ? `${p.last_name}, ${p.first_name}` : `#${patientId}`;
  }

  /** Ultimas 8 consultas: el resto se ve desde el historial de pacientes. */
  readonly consultasVisibles = computed(() => this.consultas().slice(0, 8));
  /** Cuantas consultas quedan fuera del resumen del panel. */
  readonly ocultas = computed(() =>
    Math.max(0, this.consultas().length - this.consultasVisibles().length)
  );

  /** Consultas agrupadas por paciente (mas reciente primero). */
  readonly grupos = computed(() => {
    const mapa = new Map<
      number,
      { patientId: number; nombre: string; consultas: Consulta[] }
    >();
    for (const c of this.consultasVisibles()) {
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
      this.consultas.set(consultas);
    } catch (err: any) {
      this.error.set(mensajeDeError(err, 'No se pudo cargar el panel'));
    } finally {
      this.loading.set(false);
    }
  }
}
