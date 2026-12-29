import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  AuditEntry,
  Consulta,
  ConsultaService,
  Entity,
  HistoriaClinica,
  HistoriaGenerada,
} from '../../core/consulta.service';
import { IconComponent } from '../../shared/icon.component';
import { mensajeDeError } from '../../shared/errores';
import { estadoConsultaTexto } from '../../shared/estados';
import {
  contarEntidades,
  highlightedHtml as resaltarTranscripcion,
  resaltadoOk as posicionesValidas,
} from '../../shared/resaltado';

type Tab = 'transcripcion' | 'historia' | 'fhir';

/** HU11: campo editable de la vista de historia clinica. */
interface CampoHistoria {
  key: string;
  label: string;
  esLista: boolean;
  texto: string;
  items: string[];
  visible: boolean;
}

@Component({
  selector: 'app-consulta-detalle',
  standalone: true,
  imports: [RouterLink, DatePipe, IconComponent],
  template: `
    <div class="page fade-up">
      @if (loading()) {
        <div class="card center"><div class="spinner"></div><p class="muted">Cargando...</p></div>
      } @else if (error()) {
        <!-- HU04: falla de carga -> icono de error + reintento; M5: salida clara -->
        <div class="card center">
          <app-icon name="error" [size]="32" />
          <p class="error">{{ error() }}</p>
          <div class="controls">
            @if (noEncontrada()) {
              <a class="btn btn-ghost" routerLink="/dashboard">
                <app-icon name="arrow_back" [size]="18" />
                Volver al panel
              </a>
            } @else {
              <button class="btn btn-ia" (click)="reintentarCarga()">
                <app-icon name="refresh" [size]="18" />
                Reintentar carga de transcripción
              </button>
              <a class="btn btn-ghost" routerLink="/dashboard">
                <app-icon name="arrow_back" [size]="18" />
                Volver al panel
              </a>
            }
          </div>
        </div>
      } @else {
        <!-- M1 (UX): retorno a la pantalla anterior (mismo patron que la ficha) -->
        <nav class="miga">
          <a class="link" routerLink="/dashboard">
            <app-icon name="arrow_back" [size]="16" /> Volver al panel
          </a>
        </nav>

        <!-- Cabecera -->
        <section class="card cabecera">
          <div class="cab-id">
            <span class="cab-icono"><app-icon name="receipt_long" [size]="24" /></span>
            <div>
              <span class="etiqueta">Consulta</span>
              <p class="cab-num">#{{ consultaId }}</p>
            </div>
          </div>
          <div>
            <span class="etiqueta">Estado</span>
            <p>
              <span class="badge" [class]="'badge ' + (consulta()?.status ?? '')">
                {{ estadoTexto(consulta()?.status) }}
              </span>
            </p>
          </div>
          <div>
            <span class="etiqueta">Fecha</span>
            <p>{{ consulta()?.created_at | date: 'dd/MM/yyyy HH:mm' }}</p>
          </div>
          <div>
            <span class="etiqueta">Paciente</span>
            <p>
              <a class="link" [routerLink]="['/pacientes', consulta()?.patient_id]">
                Ver ficha →
              </a>
            </p>
          </div>
          <div>
            <span class="etiqueta">Médico ID</span>
            <p>{{ consulta()?.medico_id }}</p>
          </div>
        </section>

        <!-- Pestañas -->
        <div class="tabs">
          <button
            [class.active]="tab() === 'transcripcion'"
            (click)="tab.set('transcripcion')"
          >
            <app-icon name="notes" [size]="18" />
            Transcripción
          </button>
          <button [class.active]="tab() === 'historia'" (click)="cargarHistoria()">
            <app-icon name="stethoscope" [size]="18" />
            Historia clínica
          </button>
          <button [class.active]="tab() === 'fhir'" (click)="cargarHistoria('fhir')">
            <app-icon name="data_object" [size]="18" />
            JSON FHIR
          </button>
        </div>

        <!-- TAB 1: Transcripcion + entidades -->
        @if (tab() === 'transcripcion') {
          <section class="card">
            @if (consulta()?.transcription) {
              @if (transcripcionMsg()) {
                <p class="ok">{{ transcripcionMsg() }}</p>
              }
              @if (editandoTranscripcion()) {
                <!-- R01 (tesis): correccion manual antes de generar/guardar -->
                <div class="edicion-transcripcion">
                  <textarea
                    rows="8"
                    [value]="transcripcionDraft()"
                    (input)="transcripcionDraft.set($any($event.target).value)"
                    aria-label="Corregir transcripción"
                  ></textarea>
                  <div class="edit-acciones">
                    <button
                      (click)="guardarTranscripcion()"
                      [disabled]="transcripcionSaving() || !transcripcionDraft().trim()"
                    >
                      {{ transcripcionSaving() ? 'Aplicando...' : 'Aplicar' }}
                    </button>
                    <button
                      class="btn-ghost"
                      (click)="cancelarTranscripcion()"
                      [disabled]="transcripcionSaving()"
                    >
                      Cancelar
                    </button>
                  </div>
                  @if (transcripcionError()) {
                    <p class="error">{{ transcripcionError() }}</p>
                  }
                </div>
              } @else {
              <div class="acciones-transcripcion">
                <button class="btn-ghost" (click)="editarTranscripcion()">
                  <app-icon name="edit" [size]="18" />
                  Editar transcripción
                </button>
              </div>
              @if (bajaConfianzaAsr()) {
                <p class="aviso aviso-icono">
                  <app-icon name="warning" [size]="18" [fill]="true" />
                  Confianza baja de la transcripción (ASR). Revise el
                  texto antes de generar la historia.
                </p>
              }
              @if (entities().length > 0) {
                <div class="legend">
                  @for (item of legend(); track item.label) {
                    <span class="chip" [class]="'chip ent-' + item.label.toLowerCase()">
                      {{ item.name }}: {{ item.count }}
                    </span>
                  }
                </div>
              } @else {
                <!-- HU06: literal del criterio; el flujo continua igual -->
                <p class="muted">0 entidades detectadas</p>
              }
              @if (entidadesBajas().length > 0) {
                <div class="legend bajas">
                  <span class="etiqueta">
                    <app-icon name="warning" [size]="15" />
                    Baja confianza (revise):
                  </span>
                  @for (e of entidadesBajas(); track e.start + '-' + e.end) {
                    <span class="chip chip-baja" [title]="e.label_name">
                      <app-icon name="error" [size]="13" />
                      {{ e.text }}
                    </span>
                  }
                </div>
              }
              @if (!resaltadoOk()) {
                <!-- HU07: posiciones invalidas -> texto plano + aviso -->
                <p class="aviso aviso-icono">
                  <app-icon name="warning" [size]="18" [fill]="true" />
                  Resaltado no disponible temporalmente
                </p>
              }
              <p class="transcript" [innerHTML]="highlightedHtml()"></p>
              }
            } @else {
              <p class="empty">Esta consulta aún no tiene transcripción.</p>
              <!-- M3 (UX): accion clara en consulta pendiente -->
              <div class="acciones-vacio">
                <button class="btn btn-ghost" routerLink="/grabacion">
                  <app-icon name="add_circle" [size]="18" />
                  Ir a Nueva consulta
                </button>
                <a class="btn btn-ghost" routerLink="/dashboard">Volver al panel</a>
              </div>
            }
          </section>
        }

        <!-- TAB 2: Historia clinica -->
        @if (tab() === 'historia') {
          @if (loadingHistoria()) {
            <div class="card center"><div class="spinner"></div><p class="muted">Cargando historia...</p></div>
          } @else if (historia()) {
            <section class="card">
              <div class="barra">
                <span class="etiqueta">Historia clínica generada</span>
                <div class="barra-acciones">
                  <button class="btn-ghost" (click)="descargarPdf()" [disabled]="pdfLoading()">
                    <app-icon name="picture_as_pdf" [size]="18" />
                    {{ pdfLoading() ? 'Generando...' : 'Exportar a PDF' }}
                  </button>
                  <button class="btn-ghost" (click)="backupDrive()" [disabled]="pdfLoading()">
                    <app-icon name="cloud_upload" [size]="18" />
                    Backup Drive
                  </button>
                </div>
              </div>
              @if (pdfMsg()) {
                <p class="ok">{{ pdfMsg() }}</p>
              }
              @if (pdfError()) {
                <p class="error">{{ pdfError() }}</p>
              }
              <div class="fhir-chips">
                @for (item of fhirChips(); track item.type) {
                  <span class="chip fhir">{{ item.label }}: {{ item.count }}</span>
                }
              </div>
              @if (editMsg()) {
                <p class="ok">{{ editMsg() }}</p>
              }
              @if (historia()!.contenido.dudas?.length) {
                <div class="aviso aviso-icono">
                  <app-icon name="help" [size]="18" [fill]="true" />
                  <div>
                    <strong>Dudas detectadas — revisión manual:</strong>
                    <ul>
                      @for (d of historia()!.contenido.dudas; track d) {
                        <li>{{ d }}</li>
                      }
                    </ul>
                  </div>
                </div>
              }
              @if (!formatoReconocido()) {
                <p class="aviso aviso-icono">
                  <app-icon name="warning" [size]="18" [fill]="true" />
                  Formato de secciones no reconocido
                </p>
                <button (click)="generar()" [disabled]="loadingHistoria()">
                  {{ loadingHistoria() ? 'Generando...' : 'Reintentar generación' }}
                </button>
              }
              <div class="historia">
                @for (campo of campos(); track campo.key) {
                  @if (campo.visible) {
                    @if (campo.key === 'motivo_consulta') {
                      <!-- H13 (HU10): rotulo de grupo exigido por el criterio -->
                      <h3 class="grupo-titulo">Anamnesis</h3>
                    }
                    <div class="campo" [class.alergias]="campo.key === 'alergias'">
                      <span class="etiqueta">{{ campo.label }}</span>
                      @if (editingField() === campo.key) {
                        <textarea
                          rows="3"
                          [value]="editValue()"
                          (input)="onEditInput($event)"
                          [attr.aria-label]="'Editar ' + campo.label"
                        ></textarea>
                        <div class="edit-acciones">
                          <button
                            (click)="aplicarCampo(campo)"
                            [disabled]="editSaving()"
                          >
                            {{ editSaving() ? 'Aplicando...' : 'Aplicar' }}
                          </button>
                          <button class="btn-ghost" (click)="cancelarEdicion()">
                            Cancelar
                          </button>
                        </div>
                        @if (editError()) {
                          <p class="error">{{ editError() }}</p>
                        }
                      } @else {
                        <div class="valor-fila">
                          @if (campo.esLista) {
                            @if (campo.items.length === 0) {
                              <p>—</p>
                            } @else if (campo.key === 'alergias') {
                              <p>{{ campo.items.join(', ') }}</p>
                            } @else {
                              <ul>
                                @for (item of campo.items; track item) {
                                  <li>{{ item }}</li>
                                }
                              </ul>
                            }
                          } @else {
                            <p [class.dx]="campo.key === 'diagnostico'">
                              {{ campo.texto || '—' }}
                            </p>
                          }
                          @if (campo.key !== 'resumen') {
                            <button
                              class="editar"
                              (click)="iniciarEdicion(campo)"
                              title="Editar campo"
                              [attr.aria-label]="'Editar ' + campo.label"
                            >
                              <app-icon name="edit" [size]="17" />
                            </button>
                          }
                        </div>
                      }
                    </div>
                  }
                }
              </div>

              <!-- HU21 + HU20: validacion clinica y guardado definitivo -->
              <div class="validacion">
                <span class="etiqueta">
                  <app-icon name="fact_check" [size]="15" />
                  Validación clínica
                </span>
                <div class="checks">
                  <label>
                    <input
                      type="checkbox"
                      [checked]="secciones().anamnesis"
                      (change)="toggleSeccion('anamnesis', $event)"
                    />
                    Anamnesis
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      [checked]="secciones().diagnostico"
                      (change)="toggleSeccion('diagnostico', $event)"
                    />
                    Diagnóstico
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      [checked]="secciones().tratamiento"
                      (change)="toggleSeccion('tratamiento', $event)"
                    />
                    Tratamiento
                  </label>
                </div>
                @if (!seccionesCompletas()) {
                  <p class="aviso aviso-icono">
                    <app-icon name="warning" [size]="16" />
                    Debe revisar todas las secciones antes de guardar
                  </p>
                }
                @if (confirmError()) {
                  <p class="error">{{ confirmError() }}</p>
                }
                @if (confirmMsg()) {
                  <p class="ok">{{ confirmMsg() }}</p>
                }
                <div class="confirm-fila">
                  <button
                    (click)="confirmar()"
                    [disabled]="
                      !seccionesCompletas() ||
                      confirming() ||
                      historia()!.status === 'confirmada'
                    "
                  >
                    <app-icon
                      [name]="historia()!.status === 'confirmada' ? 'check_circle' : 'save'"
                      [size]="18"
                      [fill]="true"
                    />
                    {{
                      confirming()
                        ? 'Guardando...'
                        : historia()!.status === 'confirmada'
                          ? 'Confirmada'
                          : 'Guardar y Confirmar'
                    }}
                  </button>
                  <!-- HU26: guardado temporal sin confirmar -->
                  <button class="btn-ghost" (click)="guardarBorrador()">
                    <app-icon name="draft" [size]="18" />
                    Guardar como borrador
                  </button>
                  @if (historia()!.status === 'confirmada') {
                    <span class="badge estructurada">historia confirmada</span>
                  }
                  <!-- HU26: si hay borrador local sin confirmar, permite restaurarlo -->
                  @if (borradorDisponible() && historia()!.status !== 'confirmada') {
                    <button class="btn-ghost" (click)="restaurarBorrador()">
                      <app-icon name="history" [size]="18" />
                      Restaurar borrador
                    </button>
                  }
                </div>
                @if (borradorMsg()) {
                  <p class="ok">{{ borradorMsg() }}</p>
                }
                @if (borradorError()) {
                  <p class="error">{{ borradorError() }}</p>
                }
              </div>
            </section>
          } @else {
            <section class="card center">
              <p class="empty">Esta consulta aún no tiene historia clínica.</p>
              @if (genError()) {
                <p class="error alert-error">
                  <app-icon name="error" [size]="16" /> {{ genError() }}
                </p>
              }
              @if (consulta()?.transcription) {
                <button class="btn btn-ia" (click)="generar()">
                  <app-icon name="neurology" [size]="20" />
                  {{ genError() ? 'Reintentar' : 'Generar historia clínica' }}
                </button>
              } @else {
                <!-- M3 (UX): sin transcripcion no hay boton de generar -> salir claramente -->
                <div class="acciones-vacio">
                  <button class="btn btn-ghost" routerLink="/grabacion">
                    <app-icon name="add_circle" [size]="18" />
                    Ir a Nueva consulta
                  </button>
                  <a class="btn btn-ghost" routerLink="/dashboard">Volver al panel</a>
                </div>
              }
            </section>
          }
        }

        <!-- TAB 3: FHIR editable -->
        @if (tab() === 'fhir') {
          @if (loadingHistoria()) {
            <div class="card center"><div class="spinner"></div><p class="muted">Cargando...</p></div>
          } @else if (historia()) {
            <section class="card">
              <div class="barra">
                <span class="etiqueta">Bundle FHIR R4 (editable)</span>
                <div class="barra-acciones">
                  <button class="btn-ghost" (click)="descargarJson()">
                    <app-icon name="download" [size]="18" />
                    Exportar JSON/FHIR
                  </button>
                  <button class="btn-ghost" (click)="restaurar()">
                    <app-icon name="restart_alt" [size]="18" />
                    Restaurar
                  </button>
                  <button (click)="guardarFhir()" [disabled]="saving()">
                    <app-icon name="save" [size]="18" [fill]="true" />
                    {{ saving() ? 'Guardando...' : 'Guardar' }}
                  </button>
                </div>
              </div>
              @if (saveMsg()) {
                <p class="ok">{{ saveMsg() }}</p>
              }
              @if (fhirError()) {
                <p class="error">{{ fhirError() }}</p>
              }
              <textarea
                class="json"
                spellcheck="false"
                [value]="fhirText()"
                (input)="onFhirInput($event)"
              ></textarea>

              <!-- HU13: historial de ediciones FHIR -->
              <details class="historial">
                <summary>
                  <app-icon name="history" [size]="17" />
                  Historial de cambios
                </summary>
                @if (auditLoading()) {
                  <p class="empty">Cargando...</p>
                } @else if (auditEntries().length === 0) {
                  <p class="empty">Sin ediciones registradas aún.</p>
                } @else {
                  @for (entrada of auditEntries(); track entrada.id) {
                    <div class="audit-entrada">
                      <span class="etiqueta">
                        {{ entrada.created_at | date: 'dd/MM/yyyy HH:mm' }}
                        @if (entrada.user_id !== null) {
                          · usuario #{{ entrada.user_id }}
                        }
                      </span>
                      <ul>
                        @for (ruta of rutasDiff(entrada.diff); track ruta) {
                          <li>
                            <code>{{ ruta }}</code>:
                            {{ mostrarValor(entrada.diff[ruta].antes) }} →
                            {{ mostrarValor(entrada.diff[ruta].despues) }}
                          </li>
                        }
                      </ul>
                    </div>
                  }
                }
              </details>
            </section>
          } @else {
            <section class="card center">
              <p class="empty">Genera primero la historia clínica para ver su JSON FHIR.</p>
              <!-- M3 (UX): accion clara en consulta pendiente -->
              <div class="acciones-vacio">
                <button class="btn btn-ghost" routerLink="/grabacion">
                  <app-icon name="add_circle" [size]="18" />
                  Ir a Nueva consulta
                </button>
                <a class="btn btn-ghost" routerLink="/dashboard">Volver al panel</a>
              </div>
            </section>
          }
        }
      }
    </div>
  `,
  styles: [
    `
      .page {
        max-width: 960px;
        display: flex;
        flex-direction: column;
        gap: var(--sp-4);
      }

      /* ── Cabecera ─────────────────────────────────────────── */
      .cabecera {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: var(--sp-4);
        align-items: center;
      }
      .cab-id {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
      }
      .cab-icono {
        display: grid;
        place-items: center;
        width: 46px;
        height: 46px;
        border-radius: var(--r-sm);
        background: var(--primary-50);
        color: var(--primary-700);
        flex-shrink: 0;
      }
      .cab-num {
        font-size: var(--fs-xl);
        font-weight: 800;
        margin: 0;
        letter-spacing: -0.01em;
      }
      .etiqueta {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-1);
        font-size: var(--fs-xs);
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--primary-700);
      }
      .cabecera p {
        margin: var(--sp-1) 0 0;
      }

      /* ── Estados ──────────────────────────────────────────── */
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

      /* ── Pestañas ─────────────────────────────────────────── */
      .tabs {
        display: flex;
        gap: var(--sp-2);
        border-bottom: 2px solid var(--line);
        overflow-x: auto;
        padding-bottom: 2px;
      }
      .tabs button {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-2);
        padding: 0.6rem 1.1rem;
        border: 1px solid transparent;
        border-bottom: none;
        background: transparent;
        color: var(--ink-500);
        border-radius: var(--r-sm) var(--r-sm) 0 0;
        cursor: pointer;
        font-size: var(--fs-md);
        font-weight: 600;
        white-space: nowrap;
        margin-bottom: -2px;
        transition:
          color 0.15s var(--ease),
          background 0.15s var(--ease);
      }
      .tabs button:hover {
        color: var(--primary-700);
        background: var(--primary-50);
      }
      .tabs button.active {
        background: var(--primary-700);
        border-color: var(--primary-700);
        color: #fff;
      }
      .tabs button.active:hover {
        background: var(--primary-700);
        color: #fff;
      }

      /* ── Entidades / leyenda ──────────────────────────────── */
      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: var(--sp-2);
        margin-bottom: var(--sp-3);
      }
      .legend.bajas {
        align-items: center;
        margin-top: var(--sp-2);
        margin-bottom: var(--sp-3);
      }
      .legend.bajas .etiqueta {
        color: var(--warning-700);
      }
      .chip-baja {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-1);
        background: var(--warning-100);
        border: 1px solid #fde68a;
        color: var(--warning-700);
      }
      .chip-baja .material-symbols-outlined {
        font-size: 13px;
      }
      .ent-baja {
        border-bottom: 2px dotted #d97706;
      }

      .ent {
        padding: 0.1rem 0.35rem;
        border-radius: 4px;
        font-weight: 600;
      }
      .ent-symptom {
        background: #ffedd5;
        color: #c2410c;
      }
      .ent-condition {
        background: #fee2e2;
        color: #b91c1c;
      }
      .ent-medication {
        background: #f3e8ff;
        color: #7e22ce;
      }
      .ent-allergy {
        background: #ffe4e6;
        color: #be123c;
      }
      .ent-section {
        background: #dbeafe;
        color: #1d4ed8;
      }
      .ent-per,
      .ent-misc,
      .ent-loc {
        background: #dcfce7;
        color: #15803d;
      }

      /* M1 (UX): miga de retorno al panel */
      .miga {
        font-size: var(--fs-sm);
      }
      .miga .link {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-1);
      }

      /* M3 (UX): acciones en estados vacios de consulta pendiente */
      .acciones-vacio {
        display: flex;
        justify-content: center;
        gap: var(--sp-2);
        margin-top: var(--sp-3);
        flex-wrap: wrap;
      }

      .transcript {
        background: var(--surface-alt);
        border: 1px solid var(--line);
        border-radius: var(--r-sm);
        padding: var(--sp-4);
        line-height: 1.9;
        white-space: pre-wrap;
        text-align: left;
        margin: 0;
        font-size: var(--fs-md);
      }

      /* ── R01: correccion manual de la transcripcion ───────── */
      .acciones-transcripcion {
        display: flex;
        justify-content: flex-end;
        margin-bottom: var(--sp-3);
      }
      .edicion-transcripcion textarea {
        width: 100%;
        box-sizing: border-box;
        background: var(--surface-alt);
        border: 1px solid var(--line);
        border-radius: var(--r-sm);
        padding: var(--sp-3);
        line-height: 1.8;
        font: inherit;
        color: var(--ink-900);
        resize: vertical;
      }

      /* ── Barra de acciones ────────────────────────────────── */
      .barra {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: var(--sp-3);
        gap: var(--sp-3);
        flex-wrap: wrap;
      }
      .barra-acciones {
        display: flex;
        gap: var(--sp-2);
        flex-wrap: wrap;
      }
      .fhir-chips {
        display: flex;
        flex-wrap: wrap;
        gap: var(--sp-2);
        margin-bottom: var(--sp-4);
      }
      .chip.fhir {
        background: var(--primary-100);
        color: var(--primary-800);
        font-size: var(--fs-sm);
      }

      /* ── Historia clinica ─────────────────────────────────── */
      .historia {
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        text-align: left;
      }
      .campo {
        background: var(--surface-alt);
        border: 1px solid var(--line);
        border-radius: var(--r-sm);
        padding: var(--sp-3) var(--sp-4);
        transition: border-color 0.15s var(--ease);
      }
      .campo:hover {
        border-color: var(--primary-200);
      }
      .campo p {
        margin: var(--sp-1) 0 0;
        line-height: 1.6;
      }
      .campo ul {
        margin: var(--sp-1) 0 0;
        padding-left: 1.2rem;
      }
      .campo p.dx {
        font-weight: 700;
        color: var(--danger-700);
        font-size: 1.05rem;
      }
      .campo.alergias {
        background: var(--warning-100);
        border-color: #fde68a;
      }
      .campo.alergias .etiqueta {
        color: var(--warning-700);
      }
      .valor-fila {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: var(--sp-2);
      }
      .valor-fila p,
      .valor-fila ul {
        margin: 0;
        flex: 1;
      }
      .editar {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        padding: 0;
        border: 1px solid var(--line);
        background: var(--surface);
        color: var(--ink-500);
        border-radius: var(--r-sm);
        cursor: pointer;
        flex-shrink: 0;
        transition: all 0.15s var(--ease);
      }
      .editar:hover {
        background: var(--primary-50);
        border-color: var(--primary-500);
        color: var(--primary-700);
      }
      .campo textarea {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid var(--line);
        border-radius: var(--r-sm);
        padding: var(--sp-2) var(--sp-3);
        font: inherit;
        margin-top: var(--sp-2);
      }
      .edit-acciones {
        display: flex;
        gap: var(--sp-2);
        margin-top: var(--sp-2);
      }
      .edit-acciones button {
        padding: 0.35rem 0.9rem;
        border-radius: var(--r-sm);
      }
      .edit-acciones .btn-ghost {
        background: var(--surface);
        color: var(--primary-700);
        border: 1px solid var(--primary-200);
      }

      /* ── Validacion ───────────────────────────────────────── */
      .validacion {
        border-top: 1px solid var(--line);
        margin-top: var(--sp-5);
        padding-top: var(--sp-4);
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
      }
      .checks {
        display: flex;
        gap: var(--sp-5);
        flex-wrap: wrap;
      }
      .checks label {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        font-size: var(--fs-md);
        font-weight: 500;
        cursor: pointer;
        color: var(--ink-700);
      }
      .confirm-fila {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        flex-wrap: wrap;
      }

      /* ── Avisos ───────────────────────────────────────────── */
      .aviso {
        background: var(--warning-100);
        border: 1px solid #fde68a;
        border-left: 4px solid #d97706;
        border-radius: var(--r-sm);
        padding: 0.6rem 0.85rem;
        margin: var(--sp-2) 0;
        font-size: var(--fs-sm);
        color: var(--warning-700);
      }
      .aviso-icono {
        display: flex;
        align-items: flex-start;
        gap: var(--sp-2);
      }
      .aviso-icono .material-symbols-outlined {
        margin-top: 2px;
        flex-shrink: 0;
      }
      .aviso ul {
        margin: var(--sp-1) 0 0;
        padding-left: 1.1rem;
      }
      .ok {
        color: var(--success-700);
        font-size: var(--fs-sm);
        font-weight: 500;
      }
      .error {
        color: var(--danger-700);
        font-size: var(--fs-sm);
      }

      /* ── JSON FHIR ────────────────────────────────────────── */
      .json {
        width: 100%;
        min-height: 420px;
        font-family: var(--font-mono);
        font-size: var(--fs-sm);
        line-height: 1.5;
        padding: var(--sp-3) var(--sp-4);
        border: 1px solid var(--line);
        border-radius: var(--r-sm);
        background: #0d1117;
        color: #c9d1d9;
        resize: vertical;
        tab-size: 2;
      }
      .json:focus {
        border-color: var(--primary-500);
        box-shadow: 0 0 0 3px var(--primary-100);
      }
      .historial {
        margin-top: var(--sp-5);
        border-top: 1px solid var(--line);
        padding-top: var(--sp-3);
      }
      .historial summary {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-2);
        cursor: pointer;
        font-weight: 600;
        font-size: var(--fs-sm);
        color: var(--ink-700);
        list-style: none;
      }
      .historial summary::-webkit-details-marker {
        display: none;
      }
      .audit-entrada {
        border-left: 3px solid var(--primary-200);
        padding: var(--sp-1) 0 var(--sp-1) var(--sp-3);
        margin: var(--sp-3) 0;
      }
      .audit-entrada ul {
        margin: var(--sp-1) 0 0;
        padding-left: 1.1rem;
        font-size: var(--fs-sm);
        color: var(--ink-700);
      }
      .audit-entrada code {
        background: var(--surface-alt);
        border: 1px solid var(--line-soft);
        padding: 0 0.3rem;
        border-radius: 4px;
        font-family: var(--font-mono);
        font-size: var(--fs-xs);
      }

      /* ── Centrado / vacios ────────────────────────────────── */
      .center {
        text-align: center;
        color: var(--ink-500);
      }
      .empty {
        color: var(--ink-500);
        text-align: center;
        padding: var(--sp-5) 0;
      }

      /* ── Movil ────────────────────────────────────────────── */
      @media (max-width: 640px) {
        .barra-acciones .btn-ghost,
        .barra-acciones .btn {
          flex: 1;
        }
        .tabs button {
          padding: 0.55rem 0.75rem;
          font-size: var(--fs-sm);
        }
        .checks {
          gap: var(--sp-4);
        }
        .json {
          min-height: 280px;
        }
      }
    `,
  ],
})
export class ConsultaDetalleComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly consultas = inject(ConsultaService);

  readonly consultaId = Number(this.route.snapshot.paramMap.get('id'));

  readonly consulta = signal<Consulta | null>(null);
  readonly entities = signal<Entity[]>([]);
  readonly historia = signal<HistoriaGenerada | null>(null);
  readonly tab = signal<Tab>('transcripcion');
  readonly loading = signal(true);
  readonly loadingHistoria = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  /** M5 (UX): true si la carga fallo con 404 (consulta inexistente). */
  readonly noEncontrada = signal(false);
  /** HU08/HU19: error de generacion (no sustituye la pagina; conserva el boton de reintento). */
  readonly genError = signal<string | null>(null);
  /** HU19: intentos fallidos de generación (2o fallo -> literal de la tesis). */
  private intentosGeneracion = 0;
  readonly saveMsg = signal<string | null>(null);
  readonly fhirError = signal<string | null>(null);
  readonly fhirText = signal('');
  readonly pdfLoading = signal(false);
  readonly pdfMsg = signal<string | null>(null);
  /** Mensaje de error de exportación/backup (clase "error", no "ok"). */
  readonly pdfError = signal<string | null>(null);

  // HU21: secciones clinicas marcadas como revisadas (Anamnesis/Diagnostico/Tratamiento)
  readonly secciones = signal<Record<'anamnesis' | 'diagnostico' | 'tratamiento', boolean>>({
    anamnesis: false,
    diagnostico: false,
    tratamiento: false,
  });
  readonly confirming = signal(false);
  readonly confirmMsg = signal<string | null>(null);
  readonly confirmError = signal<string | null>(null);

  // HU26: guardado temporal de la historia
  readonly borradorMsg = signal<string | null>(null);
  readonly borradorError = signal<string | null>(null);
  /** HU26: hay borrador local sin confirmar para restaurar. */
  readonly borradorDisponible = signal(false);

  // HU13: historial de ediciones FHIR
  readonly auditEntries = signal<AuditEntry[]>([]);
  readonly auditLoading = signal(false);

  // HU11: edicion por campo de la vista de historia (boton Aplicar)
  readonly editingField = signal<string | null>(null);
  readonly editValue = signal('');
  readonly editSaving = signal(false);
  readonly editMsg = signal<string | null>(null);
  readonly editError = signal<string | null>(null);

  /** R01 (tesis): el médico revisa y corrige la transcripción. */
  readonly editandoTranscripcion = signal(false);
  readonly transcripcionDraft = signal('');
  readonly transcripcionSaving = signal(false);
  readonly transcripcionMsg = signal<string | null>(null);
  readonly transcripcionError = signal<string | null>(null);

  private fhirOriginal = '';

  readonly legend = computed(() => contarEntidades(this.entities()));

  /** HU07: si alguna posicion es invalida o solapada, no hay resaltado fiable. */
  readonly resaltadoOk = computed(() =>
    posicionesValidas(this.consulta()?.transcription ?? '', this.entities())
  );

  readonly highlightedHtml = computed(() =>
    // marcarBaja: senal HU22, clase ent-baja en entidades de confianza baja
    resaltarTranscripcion(
      this.consulta()?.transcription ?? '',
      this.entities(),
      true
    )
  );

  /** HU22 senal 1: confianza ASR por debajo del umbral (-1.0). */
  readonly bajaConfianzaAsr = computed(() => {
    const c = this.consulta()?.confianza_asr;
    return typeof c === 'number' && c < -1.0;
  });

  /** HU22 senal 3: entidades del NER estadistico (baja confianza). */
  readonly entidadesBajas = computed(() =>
    this.entities().filter((e) => e.confianza === 'baja')
  );

  readonly fhirChips = computed(() => {
    const labels: Record<string, string> = {
      Patient: 'Paciente',
      Condition: 'Diagnósticos',
      MedicationRequest: 'Medicamentos',
      Observation: 'Observaciones',
      AllergyIntolerance: 'Alergias',
    };
    const summary = this.historia()?.fhir_summary ?? {};
    return Object.entries(summary).map(([type, count]) => ({
      type,
      label: labels[type] ?? type,
      count,
    }));
  });

  /** HU21: el boton se habilita solo con las 3 secciones revisadas. */
  readonly seccionesCompletas = computed(() => {
    const s = this.secciones();
    return s.anamnesis && s.diagnostico && s.tratamiento;
  });

  /** HU10: claves de sección que reconoce la vista de historia. */
  private readonly clavesSeccion: readonly string[] = [
    'motivo_consulta',
    'sintomas',
    'antecedentes',
    'examen_fisico',
    'diagnostico',
    'tratamiento',
    'seguimiento',
    'alergias',
  ];

  /** HU10: false cuando el JSON no trae ninguna sección conocida. */
  readonly formatoReconocido = computed(() => {
    const h = this.historia();
    if (!h) return true;
    const c = h.contenido as unknown as Record<string, unknown>;
    return this.clavesSeccion.some((k) => c[k] !== undefined && c[k] !== null);
  });

  /** HU11: campos de la vista de historia con valor y visibilidad. */
  readonly campos = computed<CampoHistoria[]>(() => {
    const h = this.historia();
    if (!h) return [];
    const c = h.contenido;
    const editando = this.editingField();
    const escalar = (
      key: string,
      label: string,
      valor: string,
      visible = true
    ): CampoHistoria => ({
      key,
      label,
      esLista: false,
      texto: valor ?? '',
      items: [],
      visible: visible || editando === key,
    });
    const lista = (key: string, label: string, items: string[]): CampoHistoria => ({
      key,
      label,
      esLista: true,
      texto: '',
      items: items ?? [],
      visible: (items?.length ?? 0) > 0 || editando === key,
    });
    // HU10: JSON sin formato de seccion -> seccion unica "Resumen Clinico"
    if (!this.formatoReconocido()) {
      const cr = c as unknown as Record<string, unknown>;
      const texto =
        typeof cr['resumen'] === 'string'
          ? cr['resumen']
          : JSON.stringify(c, null, 2);
      return [escalar('resumen', 'Resumen Clínico', texto)];
    }
    return [
      escalar('motivo_consulta', 'Motivo de consulta', c.motivo_consulta),
      lista('sintomas', 'Síntomas', c.sintomas),
      lista('antecedentes', 'Antecedentes', c.antecedentes),
      escalar('examen_fisico', 'Examen físico', c.examen_fisico, !!c.examen_fisico),
      escalar('diagnostico', 'Diagnóstico', c.diagnostico),
      escalar('tratamiento', 'Tratamiento', c.tratamiento),
      escalar('seguimiento', 'Seguimiento', c.seguimiento),
      lista('alergias', 'Alergias', c.alergias),
    ];
  });

  /** HU18: texto de estado literal ("Error en el procesamiento"). */
  readonly estadoTexto = estadoConsultaTexto;

  constructor() {
    void this.load();
  }

  async cargarHistoria(tab: Tab = 'historia'): Promise<void> {
    this.tab.set(tab);
    if (this.historia() || this.loadingHistoria()) {
      if (tab === 'fhir' && this.historia()) void this.cargarAudit();
      return;
    }

    this.loadingHistoria.set(true);
    try {
      const h = await this.consultas.getHistoria(this.consultaId);
      this.historia.set(h);
      this.syncSecciones(h);
      this.evaluarBorrador(h);
      this.fhirOriginal = JSON.stringify(h.fhir, null, 2);
      this.fhirText.set(this.fhirOriginal);
      if (tab === 'fhir') void this.cargarAudit();
    } catch {
      this.historia.set(null); // sin historia aun
    } finally {
      this.loadingHistoria.set(false);
    }
  }

  /** HU13: carga el historial de ediciones FHIR de la historia actual. */
  private async cargarAudit(): Promise<void> {
    const h = this.historia();
    if (!h) return;
    this.auditLoading.set(true);
    try {
      this.auditEntries.set(await this.consultas.getAudit(h.historia_id));
    } catch {
      this.auditEntries.set([]);
    } finally {
      this.auditLoading.set(false);
    }
  }

  /** HU13: rutas del diff para recorrerlas en el template. */
  rutasDiff(diff: Record<string, { antes: unknown; despues: unknown }>): string[] {
    return Object.keys(diff);
  }

  mostrarValor(valor: unknown): string {
    if (valor === null || valor === undefined) return '—';
    return typeof valor === 'string' ? valor : JSON.stringify(valor);
  }

  async generar(): Promise<void> {
    this.loadingHistoria.set(true);
    this.error.set(null);
    this.genError.set(null);
    try {
      const h = await this.consultas.generateHistoria(this.consultaId);
      this.historia.set(h);
      this.syncSecciones(h);
      this.evaluarBorrador(h);
      this.fhirOriginal = JSON.stringify(h.fhir, null, 2);
      this.fhirText.set(this.fhirOriginal);
      this.tab.set('historia');
      this.intentosGeneracion = 0;
      await this.load();
    } catch (err: any) {
      // HU08: el literal de timeout (504) llega del backend; se muestra
      // junto al boton "Generar historia clinica" para poder reintentar.
      const detail = mensajeDeError(err, 'Error al generar la historia');
      this.intentosGeneracion++;
      // HU19: 2o fallo consecutivo -> literal del criterio de la tesis
      this.genError.set(
        this.intentosGeneracion >= 2
          ? 'No fue posible completar el procesamiento, intente nuevamente más tarde'
          : detail
      );
    } finally {
      this.loadingHistoria.set(false);
    }
  }

  /** HU21: carga las secciones ya revisadas (persistidas en el backend). */
  private syncSecciones(h: HistoriaGenerada): void {
    this.secciones.set({
      anamnesis: !!h.secciones_revisadas?.['anamnesis'],
      diagnostico: !!h.secciones_revisadas?.['diagnostico'],
      tratamiento: !!h.secciones_revisadas?.['tratamiento'],
    });
    this.confirmMsg.set(null);
    this.confirmError.set(null);
  }

  toggleSeccion(key: 'anamnesis' | 'diagnostico' | 'tratamiento', event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.secciones.update((s) => ({ ...s, [key]: checked }));
    this.confirmMsg.set(null);
    this.confirmError.set(null);
  }

  /** HU11: entra en modo edicion del campo con su valor actual. */
  iniciarEdicion(campo: CampoHistoria): void {
    this.editValue.set(campo.esLista ? campo.items.join('\n') : campo.texto);
    this.editingField.set(campo.key);
    this.editMsg.set(null);
    this.editError.set(null);
  }

  cancelarEdicion(): void {
    this.editingField.set(null);
    this.editError.set(null);
  }

  onEditInput(event: Event): void {
    this.editValue.set((event.target as HTMLTextAreaElement).value);
  }

  /** HU11: aplica la edicion del campo (boton "Aplicar"). */
  async aplicarCampo(campo: CampoHistoria): Promise<void> {
    const h = this.historia();
    if (!h) return;
    const bruto = this.editValue();
    const valor: string | string[] = campo.esLista
      ? bruto
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      : bruto.trim();
    this.editSaving.set(true);
    this.editError.set(null);
    try {
      const nueva = await this.consultas.updateContenido(h.historia_id, {
        [campo.key]: valor,
      } as Partial<HistoriaClinica>);
      this.historia.set(nueva);
      this.fhirOriginal = JSON.stringify(nueva.fhir, null, 2);
      this.fhirText.set(this.fhirOriginal);
      this.syncSecciones(nueva); // HU21: la seccion editada se desmarca
      this.editingField.set(null);
      this.editMsg.set(`Campo "${campo.label}" actualizado`);
      void this.cargarAudit();
    } catch (err: any) {
      this.editError.set(mensajeDeError(err, 'Error al guardar el campo'));
    } finally {
      this.editSaving.set(false);
    }
  }

  /** HU26: guarda la historia como borrador (almacenamiento temporal). */
  guardarBorrador(): void {
    const h = this.historia();
    const c = this.consulta();
    this.borradorMsg.set(null);
    this.borradorError.set(null);
    // Esc. 2: sin datos del paciente o motivo de consulta no se guarda
    if (!c || !h?.contenido?.motivo_consulta?.trim()) {
      this.borradorError.set(
        'Debe completar los datos mínimos para guardar el borrador'
      );
      return;
    }
    try {
      localStorage.setItem(
        `scribemed_borrador_${h.historia_id}`,
        JSON.stringify({
          historia_id: h.historia_id,
          consulta_id: h.consulta_id,
          contenido: h.contenido,
          guardado_en: new Date().toISOString(),
        })
      );
      // Esc. 1: literal exacto del criterio de aceptacion
      this.borradorMsg.set('Borrador guardado correctamente');
    } catch {
      // C2: localStorage lleno o bloqueado no debe mostrar un mensaje engañoso
      this.borradorError.set('No fue posible guardar el borrador');
    }
  }

  /** HU26: si hay borrador local de esta historia sin confirmar, ofrece restaurarlo. */
  private evaluarBorrador(h: HistoriaGenerada): void {
    try {
      const existe = !!localStorage.getItem(`scribemed_borrador_${h.historia_id}`);
      this.borradorDisponible.set(existe && h.status !== 'confirmada');
    } catch {
      this.borradorDisponible.set(false);
    }
  }

  /** HU26: reemplaza el contenido en pantalla por el borrador guardado localmente. */
  restaurarBorrador(): void {
    const h = this.historia();
    if (!h) return;
    try {
      const raw = localStorage.getItem(`scribemed_borrador_${h.historia_id}`);
      if (!raw) return;
      const borrador = JSON.parse(raw);
      this.historia.set({ ...h, contenido: borrador.contenido });
      this.borradorDisponible.set(false);
      this.borradorError.set(null);
      this.borradorMsg.set('Borrador restaurado correctamente');
    } catch {
      this.borradorMsg.set(null);
      this.borradorError.set('No fue posible restaurar el borrador');
    }
  }

  /** HU20+HU21: guardado definitivo de la historia clinica. */
  async confirmar(): Promise<void> {
    const h = this.historia();
    if (!h || !this.seccionesCompletas()) return;
    this.confirming.set(true);
    this.confirmError.set(null);
    this.confirmMsg.set(null);
    try {
      const r = await this.consultas.confirmarHistoria(h.historia_id, this.secciones());
      this.historia.set({
        ...h,
        status: r.status,
        secciones_revisadas: r.secciones_revisadas,
      });
      // HU12: si habia un pendiente local de esta historia, se sincronizo
      localStorage.removeItem(`scribemed_pendiente_${h.historia_id}`);
      // HU12: literal exacto del criterio de aceptacion de la tesis
      this.confirmMsg.set('Historia clínica guardada con éxito');
    } catch (err: any) {
      // HU12: sin conexion, guarda localmente para sincronizar despues
      if (err?.status === 0) {
        // H4: solo se afirma el guardado local si ocurrio realmente
        let guardadoLocal = false;
        try {
          localStorage.setItem(
            `scribemed_pendiente_${h.historia_id}`,
            JSON.stringify({
              historia_id: h.historia_id,
              consulta_id: h.consulta_id,
              secciones_revisadas: this.secciones(),
              guardado_en: new Date().toISOString(),
            })
          );
          guardadoLocal = true;
        } catch {
          // localStorage lleno o bloqueado (H4): no se registra pendiente
          guardadoLocal = false;
        }
        this.confirmError.set(
          guardadoLocal
            ? 'Error de red: La historia se ha guardado localmente, intente sincronizar más tarde'
            : 'Error de red: no se pudo guardar la historia ni localmente, verifique su conexión e intente nuevamente'
        );
      } else {
        this.confirmError.set(
          mensajeDeError(err, 'No fue posible confirmar la historia')
        );
      }
    } finally {
      this.confirming.set(false);
    }
  }

  onFhirInput(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.fhirText.set(value);
    this.saveMsg.set(null);
    try {
      JSON.parse(value);
      this.fhirError.set(null);
    } catch (e: any) {
      this.fhirError.set('JSON inválido: ' + e.message);
    }
  }

  restaurar(): void {
    this.fhirText.set(this.fhirOriginal);
    this.fhirError.set(null);
    this.saveMsg.set(null);
  }

  /** HU28: descarga el Bundle FHIR como archivo .json. */
  descargarJson(): void {
    const texto = this.fhirText();
    try {
      JSON.parse(texto);
    } catch (e: any) {
      this.fhirError.set('No fue posible generar el archivo JSON');
      return;
    }
    try {
      const blob = new Blob([texto], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `historia_consulta_${this.consultaId}_fhir.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      this.fhirError.set(null);
    } catch {
      this.fhirError.set('No fue posible generar el archivo JSON');
    }
  }

  /** Descarga el PDF de la historia clinica. */
  async descargarPdf(): Promise<void> {
    this.pdfLoading.set(true);
    this.pdfMsg.set(null);
    this.pdfError.set(null);
    try {
      await this.consultas.downloadPdf(this.consultaId);
      this.pdfMsg.set('PDF descargado correctamente.');
    } catch (err: any) {
      // HU15: literal exacto del criterio de aceptacion de la tesis
      this.pdfError.set(
        'Ha ocurrido un error al intentar generar el archivo PDF, contacte al soporte técnico'
      );
      console.error('Error al generar el PDF:', err);
    } finally {
      this.pdfLoading.set(false);
    }
  }

  /** Sube el PDF a Google Drive (responde 503 si no esta configurado). */
  async backupDrive(): Promise<void> {
    this.pdfLoading.set(true);
    this.pdfMsg.set(null);
    this.pdfError.set(null);
    try {
      const res = await this.consultas.backupPdf(this.consultaId);
      const link = res.file?.['webViewLink'];
      this.pdfMsg.set(`${res.detail}${link ? ' — ' + link : ''}`);
    } catch (err: any) {
      this.pdfError.set(mensajeDeError(err, 'No se pudo subir a Google Drive'));
    } finally {
      this.pdfLoading.set(false);
    }
  }

  async guardarFhir(): Promise<void> {
    const h = this.historia();
    if (!h) return;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(this.fhirText());
    } catch (e: any) {
      this.fhirError.set('JSON inválido: ' + e.message);
      return;
    }
    this.saving.set(true);
    this.saveMsg.set(null);
    this.fhirError.set(null);
    try {
      await this.consultas.updateFhir(h.historia_id, parsed);
      this.fhirOriginal = this.fhirText();
      this.saveMsg.set('Guardado. Estado de la historia: revision');
    } catch (err: any) {
      this.fhirError.set(mensajeDeError(err, 'No se pudo guardar'));
    } finally {
      this.saving.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      this.consulta.set(await this.consultas.getConsulta(this.consultaId));
      try {
        const ner = await this.consultas.getEntities(this.consultaId);
        this.entities.set(ner.entities);
      } catch {
        this.entities.set([]);
      }
    } catch (err: any) {
      this.noEncontrada.set(err?.status === 404);
      this.error.set(mensajeDeError(err, 'No se pudo cargar la consulta'));
    } finally {
      this.loading.set(false);
    }
  }

  /** HU04: reintenta la carga de la transcripcion desde el servidor. */
  reintentarCarga(): void {
    this.loading.set(true);
    this.error.set(null);
    this.noEncontrada.set(false);
    void this.load();
  }

  /** R01 (tesis): entra en modo edicion de la transcripcion. */
  editarTranscripcion(): void {
    this.transcripcionDraft.set(this.consulta()?.transcription ?? '');
    this.transcripcionMsg.set(null);
    this.transcripcionError.set(null);
    this.editandoTranscripcion.set(true);
  }

  cancelarTranscripcion(): void {
    this.editandoTranscripcion.set(false);
    this.transcripcionError.set(null);
  }

  /**
   * R01: guarda la correccion del medico. Si la consulta estaba
   * "pendiente" (HU03) la transcripcion manual la habilita para
   * generar la historia; las entidades se recalculan en el servidor.
   */
  async guardarTranscripcion(): Promise<void> {
    const texto = this.transcripcionDraft().trim();
    if (!texto) {
      this.transcripcionError.set('La transcripción no puede quedar vacía');
      return;
    }
    this.transcripcionSaving.set(true);
    this.transcripcionError.set(null);
    try {
      await this.consultas.updateTranscripcion(this.consultaId, texto);
      this.editandoTranscripcion.set(false);
      this.transcripcionMsg.set('Transcripción actualizada');
      await this.load();
    } catch (err: any) {
      this.transcripcionError.set(
        mensajeDeError(err, 'No se pudo guardar la transcripción')
      );
    } finally {
      this.transcripcionSaving.set(false);
    }
  }
}
