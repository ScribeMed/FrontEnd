import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  AccessEntry,
  AdminService,
  Metricas,
  SystemConfig,
  Usuario,
} from '../../core/admin.service';
import { AuthService } from '../../core/auth.service';
import { IconComponent } from '../../shared/icon.component';
import { mensajeDeError } from '../../shared/errores';
import { PAGE_SIZE } from '../../shared/paginacion';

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
        <div class="card"><p class="error" role="alert">{{ error() }}</p></div>
      } @else if (m()) {
        <!-- HU29: periodo de analisis (seleccionar periodo + Consultar) -->
        <section class="card filtros">
          <span class="etiqueta">Periodo de análisis</span>
          <input
            type="date"
            aria-label="Desde"
            [value]="periodoDesde()"
            (input)="periodoDesde.set($any($event.target).value)"
          />
          <span class="muted">a</span>
          <input
            type="date"
            aria-label="Hasta"
            [value]="periodoHasta()"
            (input)="periodoHasta.set($any($event.target).value)"
          />
          <button class="btn" [disabled]="consultando()" (click)="consultarPeriodo()">
            {{ consultando() ? 'Consultando...' : 'Consultar' }}
          </button>
          <button class="btn btn-ghost" (click)="limpiarPeriodo()">Limpiar</button>
        </section>

        @if (sinDatos()) {
          <!-- HU29: literal del criterio; no se generan indicadores -->
          <div class="card center">
            <p class="muted">No existen datos suficientes para generar métricas</p>
          </div>
        } @else {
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

          <!-- Tabla 10: completitud del registro (M1) y tasa de corrección (M2) -->
          <div class="card metrica">
            <span class="metrica-icono"><app-icon name="fact_check" [size]="24" /></span>
            <h2>Calidad del registro</h2>
            <p class="big">{{ m()!.calidad.completitud_registro_pct ?? '—' }}%</p>
            <p class="muted">
              completitud del registro clínico ({{ m()!.calidad.campos_obligatorios_evaluados }} campos obligatorios)
            </p>
            <p class="big">{{ m()!.calidad.tasa_correccion_pct ?? '—' }}%</p>
            <p class="muted">
              tasa de corrección médica ({{ m()!.calidad.campos_generados_ia }} campos generados por IA)
            </p>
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
        }

        <!-- HU24: auditoria de accesos -->
        <section class="card lista">
          <h2 class="lista-titulo">
            <app-icon name="shield" [size]="20" />
            Auditoría de accesos
            <span class="muted">(usuario / fecha / acción)</span>
          </h2>
          <!-- HU24: rango de fechas + Buscar -->
          <div class="filtros filtros-aud">
            <span class="etiqueta">Rango de fechas</span>
            <input
              type="date"
              aria-label="Fecha inicial"
              [value]="rangoDesde()"
              (input)="rangoDesde.set($any($event.target).value)"
            />
            <span class="muted">a</span>
            <input
              type="date"
              aria-label="Fecha final"
              [value]="rangoHasta()"
              (input)="rangoHasta.set($any($event.target).value)"
            />
            <button class="btn" (click)="buscarAccesos()">Buscar</button>
            <button class="btn btn-ghost" (click)="limpiarAccesos()">Limpiar</button>
          </div>
          @if (accesosError()) {
            <p class="error" role="alert">{{ accesosError() }}</p>
          }
          @if (accesos().length === 0) {
            @if (rangoAplicado()) {
              <!-- HU24: literal del criterio cuando el rango no tiene registros -->
              <p class="muted">No se encontraron registros de acceso para el periodo seleccionado</p>
            } @else {
              <p class="muted">Sin accesos registrados todavía.</p>
            }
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
                  @for (a of accesosPaginados(); track a.id) {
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
            @if (accesos().length > accesosPaginados().length) {
              <!-- M6 (UX): paginacion en bloques de 50 -->
              <div class="paginacion">
                <span class="muted">
                  Mostrando {{ accesosPaginados().length }} de {{ accesos().length }} accesos
                </span>
                <button class="btn btn-ghost" (click)="masAccesos()">Mostrar más</button>
              </div>
            }
          }
        </section>

        <!-- HU25/HU30: politica de purga y copia de seguridad -->
        <section class="card lista">
          <h2 class="lista-titulo">
            <app-icon name="settings" [size]="20" />
            Configuración del sistema
          </h2>
          @if (ultimoBackup() && !ultimoBackup()!.exito) {
            <!-- HU30 esc. 2: fallo del respaldo -> alerta al administrador -->
            <p class="aviso aviso-icono">
              <app-icon name="warning" [size]="16" />
              Última copia de seguridad falló: {{ ultimoBackup()!.detalle }}
            </p>
          }
          <div class="filtros">
            <span class="etiqueta">Permanencia máxima de archivos temporales (horas)</span>
            <input
              type="number"
              min="1"
              max="8760"
              aria-label="Horas de permanencia"
              [value]="purgaHoras()"
              (input)="purgaHoras.set(+$any($event.target).value)"
            />
            <button class="btn" [disabled]="guardandoConfig()" (click)="guardarPurga()">
              {{ guardandoConfig() ? 'Guardando...' : 'Guardar política' }}
            </button>
          </div>
          <div class="filtros">
            <span class="etiqueta">Frecuencia de copia de seguridad (días)</span>
            <input
              type="number"
              min="1"
              max="365"
              aria-label="Días entre respaldos"
              [value]="frecuenciaDias()"
              (input)="frecuenciaDias.set(+$any($event.target).value)"
            />
            <button class="btn" [disabled]="guardandoConfig()" (click)="guardarFrecuencia()">
              {{ guardandoConfig() ? 'Guardando...' : 'Guardar frecuencia' }}
            </button>
          </div>
          @if (ultimoBackup()) {
            <p class="muted">
              Último respaldo: {{ ultimoBackup()!.creado_en | date: 'dd/MM/yy HH:mm' }}
              — {{ ultimoBackup()!.exito ? 'exitoso' : 'con errores' }}
            </p>
          }
          @if (configMsg()) {
            <p class="ok">{{ configMsg() }}</p>
          }
          @if (configError()) {
            <p class="error" role="alert">{{ configError() }}</p>
          }
        </section>

        <!-- HU23: gestion de usuarios (crear usuario + rol) -->
        <section class="card lista">
          <h2 class="lista-titulo">
            <app-icon name="group" [size]="20" />
            Gestión de usuarios
          </h2>
          <div class="filtros">
            <input
              placeholder="Usuario"
              aria-label="Nombre de usuario"
              [value]="nuevoUsername()"
              (input)="nuevoUsername.set($any($event.target).value)"
            />
            <input
              placeholder="Nombre completo"
              aria-label="Nombre completo"
              [value]="nuevoNombre()"
              (input)="nuevoNombre.set($any($event.target).value)"
            />
            <span class="pass-wrap">
              <input
                [type]="passVisible() ? 'text' : 'password'"
                placeholder="Contraseña"
                aria-label="Contraseña"
                [value]="nuevoPassword()"
                (input)="nuevoPassword.set($any($event.target).value)"
              />
              <!-- Mostrar/ocultar contraseña (accesibilidad: aria-pressed + target >= 24px) -->
              <button
                type="button"
                class="toggle-pass"
                (click)="passVisible.set(!passVisible())"
                [attr.aria-label]="passVisible() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                [attr.aria-pressed]="passVisible()"
              >
                <app-icon [name]="passVisible() ? 'visibility_off' : 'visibility'" [size]="18" />
              </button>
            </span>
            <select
              aria-label="Rol"
              [value]="nuevoRol()"
              (change)="nuevoRol.set($any($event.target).value)"
            >
              <option value="medico">Médico</option>
              <option value="admin">Administrador</option>
            </select>
            <button class="btn" [disabled]="creandoUsuario()" (click)="crearUsuario()">
              {{ creandoUsuario() ? 'Creando...' : 'Crear usuario' }}
            </button>
          </div>
          @if (usuarioMsg()) {
            <p class="ok">{{ usuarioMsg() }}</p>
          }
          @if (usuarioError()) {
            <p class="error" role="alert">{{ usuarioError() }}</p>
          }
          @if (usuarios().length > 0) {
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Usuario</th>
                    <th>Nombre</th>
                    <th>Rol</th>
                  </tr>
                </thead>
                <tbody>
                  @for (u of usuariosPaginados(); track u.id) {
                    <tr>
                      <td>
                        <span class="usuario">
                          <span class="ini">{{ u.username.charAt(0) }}</span>
                          <strong>{{ u.username }}</strong>
                        </span>
                      </td>
                      <td>{{ u.full_name }}</td>
                      <td><span class="badge" [class]="'badge ' + u.role">{{ u.role }}</span></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            @if (usuarios().length > usuariosPaginados().length) {
              <!-- M6 (UX): paginacion en bloques de 50 -->
              <div class="paginacion">
                <span class="muted">
                  Mostrando {{ usuariosPaginados().length }} de {{ usuarios().length }} usuarios
                </span>
                <button class="btn btn-ghost" (click)="masUsuarios()">Mostrar más</button>
              </div>
            }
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

      /* HU24/HU29: controles de periodo (fechas + boton) */
      .filtros {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        flex-wrap: wrap;
        padding: var(--sp-3) var(--sp-4);
      }
      /* Mostrar/ocultar contraseña (WCAG: target >= 24px, aria-pressed) */
      .pass-wrap {
        position: relative;
        display: inline-flex;
      }
      .pass-wrap input {
        padding-right: 2.2rem;
      }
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
      .filtros .etiqueta {
        font-size: var(--fs-sm);
        font-weight: 600;
        color: var(--ink-500);
      }
      .filtros-aud {
        padding: 0 0 var(--sp-3);
        border-bottom: 1px solid var(--border, #e5e7eb);
        margin-bottom: var(--sp-3);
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

      /* M6 (UX): paginacion de las tablas largas */
      .paginacion {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--sp-3);
        margin-top: var(--sp-3);
        flex-wrap: wrap;
        font-size: var(--fs-sm);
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

  // M6 (UX): paginacion en bloques de 50 (accesos y usuarios pueden ser cientos)
  readonly pageSize = PAGE_SIZE;
  readonly accesosVisible = signal(this.pageSize);
  readonly usuariosVisible = signal(this.pageSize);
  readonly accesosPaginados = computed(() => this.accesos().slice(0, this.accesosVisible()));
  /** Los usuarios se muestran mas recientes primero (el backend los envia por id ascendente). */
  readonly usuariosPaginados = computed(() =>
    [...this.usuarios()].reverse().slice(0, this.usuariosVisible())
  );

  masAccesos(): void {
    this.accesosVisible.update((v) => v + this.pageSize);
  }

  masUsuarios(): void {
    this.usuariosVisible.update((v) => v + this.pageSize);
  }
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  // HU29: periodo de analisis del panel de metricas
  readonly periodoDesde = signal('');
  readonly periodoHasta = signal('');
  readonly consultando = signal(false);
  readonly periodoAplicado = signal(false);

  // HU24: rango de fechas de la auditoria de accesos
  readonly rangoDesde = signal('');
  readonly rangoHasta = signal('');
  readonly rangoAplicado = signal(false);
  /** Error aislado del filtro de auditoria: no debe ocultar el panel. */
  readonly accesosError = signal<string | null>(null);

  // HU25/HU30: politica de purga y frecuencia de respaldo
  readonly purgaHoras = signal(24);
  readonly frecuenciaDias = signal(1);
  readonly guardandoConfig = signal(false);
  readonly configMsg = signal<string | null>(null);
  readonly configError = signal<string | null>(null);
  readonly ultimoBackup = signal<SystemConfig['backup_ultimo']>(null);

  // HU23: gestion de usuarios
  readonly usuarios = signal<Usuario[]>([]);
  readonly nuevoUsername = signal('');
  readonly nuevoNombre = signal('');
  readonly nuevoPassword = signal('');
  /** Muestra/oculta la contraseña del formulario de creación de usuario. */
  readonly passVisible = signal(false);
  readonly nuevoRol = signal<'medico' | 'admin'>('medico');
  readonly creandoUsuario = signal(false);
  readonly usuarioMsg = signal<string | null>(null);
  readonly usuarioError = signal<string | null>(null);

  /** HU29 (H7): el criterio es un periodo sin historias clínicas procesadas
   *  (no exige también consultas en cero). */
  readonly sinDatos = computed(() => {
    const m = this.m();
    if (!m || !this.periodoAplicado()) return false;
    return m.volumen.historias === 0;
  });

  /** HU24: consulta el log en el servidor con el rango seleccionado. */
  async buscarAccesos(): Promise<void> {
    this.rangoAplicado.set(!!(this.rangoDesde() || this.rangoHasta()));
    // El error de este filtro es propio de la auditoria: si se propagara
    // a `error()` la pagina completa se sustituiria por el mensaje.
    this.accesosError.set(null);
    try {
      this.accesos.set(
        await this.adminService.accessLog(
          this.rangoDesde() || undefined,
          this.rangoHasta() || undefined
        )
      );
    } catch (err: any) {
      this.accesosError.set(
        mensajeDeError(err, 'No se pudo filtrar la auditoría de accesos')
      );
    }
  }

  /** Limpia el rango del filtro de auditoria y vuelve al listado completo. */
  limpiarAccesos(): void {
    this.rangoDesde.set('');
    this.rangoHasta.set('');
    void this.buscarAccesos();
  }

  /** Limpia el periodo de metricas y recarga el rango completo. */
  limpiarPeriodo(): void {
    this.periodoDesde.set('');
    this.periodoHasta.set('');
    void this.consultarPeriodo();
  }

  /** HU29: reconsulta las metricas con el periodo elegido. */
  async consultarPeriodo(): Promise<void> {
    this.consultando.set(true);
    this.error.set(null);
    try {
      const m = await this.adminService.metricas(
        this.periodoDesde() || undefined,
        this.periodoHasta() || undefined
      );
      this.m.set(m);
      this.periodoAplicado.set(
        !!(this.periodoDesde() || this.periodoHasta())
      );
    } catch (err: any) {
      this.error.set(
        mensajeDeError(err, 'No se pudo cargar el panel de administración')
      );
    } finally {
      this.consultando.set(false);
    }
  }

  constructor() {
    void this.load();
  }

  /** HU25 esc. 1: guarda y aplica la politica de purga. */
  guardarPurga(): void {
    void this.guardarConfig({
      purga_max_age_hours: this.purgaHoras(),
    }, 'Política de purga guardada correctamente');
  }

  /** HU30: guarda la frecuencia del respaldo programado. */
  guardarFrecuencia(): void {
    void this.guardarConfig({
      backup_frecuencia_dias: this.frecuenciaDias(),
    }, 'Frecuencia de copia de seguridad guardada correctamente');
  }

  private async guardarConfig(
    cambios: { purga_max_age_hours?: number; backup_frecuencia_dias?: number },
    mensaje: string
  ): Promise<void> {
    this.guardandoConfig.set(true);
    this.configMsg.set(null);
    this.configError.set(null);
    try {
      const cfg = await this.adminService.updateConfig(cambios);
      this.aplicarConfig(cfg);
      this.configMsg.set(mensaje);
    } catch (err: any) {
      this.configError.set(
        mensajeDeError(err, 'No se pudo guardar la configuración')
      );
    } finally {
      this.guardandoConfig.set(false);
    }
  }

  /** HU23 esc. 1: crea un usuario con rol valido. */
  async crearUsuario(): Promise<void> {
    this.usuarioMsg.set(null);
    this.usuarioError.set(null);
    if (!this.nuevoUsername() || !this.nuevoNombre() || !this.nuevoPassword()) {
      this.usuarioError.set('Complete los datos obligatorios del usuario');
      return;
    }
    this.creandoUsuario.set(true);
    try {
      await this.adminService.crearUsuario({
        username: this.nuevoUsername(),
        full_name: this.nuevoNombre(),
        password: this.nuevoPassword(),
        role: this.nuevoRol(),
      });
      this.usuarioMsg.set('Usuario creado correctamente');
      this.nuevoUsername.set('');
      this.nuevoNombre.set('');
      this.nuevoPassword.set('');
      this.nuevoRol.set('medico');
      this.usuarios.set(await this.adminService.usuarios());
    } catch (err: any) {
      this.usuarioError.set(
        mensajeDeError(err, 'No se pudo crear el usuario')
      );
    } finally {
      this.creandoUsuario.set(false);
    }
  }

  private aplicarConfig(cfg: SystemConfig): void {
    this.purgaHoras.set(cfg.purga_max_age_hours);
    this.frecuenciaDias.set(cfg.backup_frecuencia_dias);
    this.ultimoBackup.set(cfg.backup_ultimo);
  }

  etiquetas(): [string, number][] {
    return Object.entries(this.m()?.entidades.por_etiqueta ?? {});
  }

  private async load(): Promise<void> {
    try {
      const [metricas, accesos, cfg, usuarios] = await Promise.all([
        this.adminService.metricas(),
        this.adminService.accessLog(),
        this.adminService.config(),
        this.adminService.usuarios(),
      ]);
      this.m.set(metricas);
      this.accesos.set(accesos);
      this.aplicarConfig(cfg);
      this.usuarios.set(usuarios);
    } catch (err: any) {
      this.error.set(
        mensajeDeError(err, 'No se pudo cargar el panel de administración')
      );
    } finally {
      this.loading.set(false);
    }
  }
}
