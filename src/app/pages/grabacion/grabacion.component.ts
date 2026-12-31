import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AudioService, RecordingState } from '../../core/audio.service';
import { ConsultaService, Entity, HistoriaGenerada } from '../../core/consulta.service';
import { PacienteService, Patient } from '../../core/paciente.service';
import { IconComponent } from '../../shared/icon.component';
import { mensajeDeError } from '../../shared/errores';
import {
  contarEntidades,
  highlightedHtml as resaltarTranscripcion,
  resaltadoOk as posicionesValidas,
} from '../../shared/resaltado';

type Step =
  | 'paciente'
  | 'grabacion'
  | 'procesando'
  | 'resultado'
  | 'generando'
  | 'historia'
  | 'error';

const PASOS = [
  { label: 'Paciente', icon: 'person' },
  { label: 'Grabación', icon: 'mic' },
  { label: 'Transcripción', icon: 'description' },
  { label: 'Historia', icon: 'clinical_notes' },
];

@Component({
  selector: 'app-grabacion',
  standalone: true,
  imports: [ReactiveFormsModule, IconComponent],
  template: `
    <div class="page fade-up">
      <!-- Asistente de pasos -->
      <ol class="pasos" aria-label="Progreso de la consulta">
        @for (p of PASOS; track p.label; let i = $index) {
          <li
            [class.activo]="i === faseIndex()"
            [class.hecho]="i < faseIndex()"
          >
            <span class="paso-marca">
              @if (i < faseIndex()) {
                <app-icon name="check" [size]="15" [fill]="true" />
              } @else {
                <span class="paso-num">{{ i + 1 }}</span>
              }
            </span>
            <span class="paso-label">{{ p.label }}</span>
          </li>
        }
      </ol>

      <!-- PASO 1: Datos del paciente -->
      @if (step() === 'paciente') {
        <section class="card">
          <h2>
            <app-icon name="person" [size]="22" />
            Datos del paciente
          </h2>
          <form [formGroup]="patientForm" (ngSubmit)="startRecording()" class="grid">
            @if (pacienteExistente()) {
              <!-- Paciente de una cita anterior: se crea una 2a consulta -->
              <div class="paciente-ok">
                <app-icon name="check_circle" [size]="18" [fill]="true" />
                <span>
                  <strong>Paciente existente</strong>:
                  {{ pacienteExistente()!.last_name }},
                  {{ pacienteExistente()!.first_name }} — DNI
                  {{ pacienteExistente()!.dni }} · {{ edadPaciente() }}
                </span>
                <span class="paciente-ok-nota">
                  Se creará una <strong>nueva consulta</strong> para este paciente
                  (quedará agrupada en su historial).
                </span>
              </div>
            } @else {
              <label>Nombre
                <input formControlName="first_name" />
              </label>
              <label>Apellido
                <input formControlName="last_name" />
              </label>
              <label>DNI
                <input formControlName="dni" maxlength="15" />
              </label>
              <label>Fecha de nacimiento
                <input formControlName="birth_date" type="date" />
              </label>
              <label>Sexo
                <select formControlName="sex">
                  <option value="F">Femenino</option>
                  <option value="M">Masculino</option>
                </select>
              </label>

              <!-- Reutilizar paciente de una cita anterior (evita el 409 de DNI) -->
              <div class="buscar-fila">
                <button
                  type="button"
                  class="btn btn-ghost"
                  (click)="buscarPaciente()"
                  [disabled]="busy() || patientForm.controls.dni.value.length < 8"
                >
                  <app-icon name="search" [size]="18" />
                  Buscar paciente por DNI
                </button>
                @if (msgBusqueda()) {
                  <span class="msg-busqueda">
                    <app-icon name="info" [size]="16" /> {{ msgBusqueda() }}
                  </span>
                }
              </div>
            }

            <div class="acciones-form">
              <!-- HU16: valida los datos y asocia el paciente a la consulta;
                   el consentimiento (HU17) se registra en el paso 2. -->
              <button
                type="submit"
                [disabled]="busy()"
              >
                <app-icon name="arrow_forward" [size]="18" />
                Continuar
              </button>
              <button
                type="button"
                class="btn-ghost"
                (click)="goBack()"
                [disabled]="busy()"
              >
                <app-icon name="arrow_back" [size]="18" />
                Volver al panel
              </button>
              @if (pacienteExistente()) {
                <button
                  type="button"
                  class="btn-ghost"
                  (click)="cambiarPaciente()"
                  [disabled]="busy()"
                >
                  <app-icon name="swap_horiz" [size]="18" />
                  Elegir otro paciente
                </button>
              }
            </div>
          </form>
        </section>
      }

      <!-- PASO 2: Grabacion -->
      @if (step() === 'grabacion') {
        <section class="card center">
          <h2>
            <app-icon name="mic" [size]="22" />
            Grabación de la consulta
          </h2>
          @if (avisoReutilizado()) {
            <!-- G7: aviso de reutilizacion del paciente (409) antes de capturar -->
            <p class="aviso aviso-icono aviso-reuse">
              <app-icon name="check_circle" [size]="18" />
              Se reutilizó el paciente existente con ese DNI
            </p>
          }
          <div class="timer" [class.active]="audio.state() === 'recording'">
            {{ audio.formattedTime }}
          </div>
          <p class="status">
            @switch (audio.state()) {
              @case ('recording') {
                <span class="punto-rojo" aria-hidden="true"></span> Grabando...
              }
              @case ('paused') {
                <app-icon name="pause_circle" [size]="18" /> Pausado
              }
              @default {
                <app-icon name="fiber_manual_record" [size]="18" /> Listo para grabar
              }
            }
          </p>

          <!-- HU17: consentimiento informado justo antes de iniciar la captura -->
          <label class="consentimiento">
            <input
              type="checkbox"
              [checked]="consent()"
              (change)="consent.set(!consent())"
            />
            <span>
              <app-icon name="gavel" [size]="16" />
              El paciente brindó <strong>consentimiento verbal</strong> para la
              grabación (el médico da fe de la aceptación del paciente)
            </span>
          </label>
          @if (!consent()) {
            <p class="aviso-consent">
              <app-icon name="warning" [size]="16" />
              Se requiere consentimiento del paciente para iniciar la captura de audio
            </p>
          }

          <div class="controls">
            @if (audio.state() === 'idle') {
              <button
                class="btn btn-record"
                (click)="iniciarAudio()"
                [disabled]="!consent()"
              >
                <app-icon name="play_arrow" [size]="20" [fill]="true" />
                Iniciar grabación
              </button>
            }
            @if (audio.state() === 'recording') {
              <button class="btn btn-ghost" (click)="audio.pause()">
                <app-icon name="pause" [size]="18" />
                Pausar
              </button>
              <button class="btn btn-stop" (click)="finishRecording()">
                <app-icon name="stop" [size]="18" [fill]="true" />
                Detener
              </button>
            }
            @if (audio.state() === 'paused') {
              <button class="btn btn-record" (click)="audio.resume()">
                <app-icon name="play_arrow" [size]="20" [fill]="true" />
                Reanudar
              </button>
              <button class="btn btn-stop" (click)="finishRecording()">
                <app-icon name="stop" [size]="18" [fill]="true" />
                Detener
              </button>
            }
            <!-- M2 (UX): salida del paso 2; la consulta creada queda pendiente -->
            <button class="btn btn-ghost" (click)="cancelarCaptura()">
              <app-icon name="close" [size]="18" />
              Cancelar consulta
            </button>
          </div>
        </section>
      }

      <!-- PASO 3: Procesando -->
      @if (step() === 'procesando') {
        <section class="card center">
          <h2>
            <app-icon name="graphic_eq" [size]="22" />
            Transcribiendo...
          </h2>
          <div class="spinner"></div>
          <p class="status">Whisper está procesando el audio (esto puede tardar unos segundos)</p>
        </section>
      }

      <!-- PASO 4: Resultado -->
      @if (step() === 'resultado') {
        <section class="card">
          <h2>
            <app-icon name="description" [size]="22" />
            Transcripción + entidades detectadas
          </h2>
          @if (transcription()) {
            @if (editandoTranscripcion()) {
              <!-- R01: correccion manual de la transcripcion en el paso 4 -->
              <div class="edicion-transcripcion">
                <textarea
                  rows="8"
                  [value]="transcripcionDraft()"
                  (input)="transcripcionDraft.set($any($event.target).value)"
                  aria-label="Corregir transcripción"
                ></textarea>
                <div class="edit-acciones">
                  <button
                    class="btn"
                    (click)="guardarTranscripcion()"
                    [disabled]="transcripcionSaving() || !transcripcionDraft().trim()"
                  >
                    {{ transcripcionSaving() ? 'Aplicando...' : 'Aplicar' }}
                  </button>
                  <button
                    class="btn btn-ghost"
                    (click)="cancelarTranscripcion()"
                    [disabled]="transcripcionSaving()"
                  >
                    Cancelar
                  </button>
                </div>
                @if (transcripcionError()) {
                  <p class="error" role="alert">{{ transcripcionError() }}</p>
                }
              </div>
            } @else {
              <div class="acciones-transcripcion">
                <button class="btn btn-ghost" (click)="editarTranscripcion()">
                  <app-icon name="edit" [size]="18" />
                  Editar transcripción
                </button>
              </div>
              @if (bajaConfianzaAsr()) {
                <!-- HU22 senal 1: ASR por debajo del umbral -->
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
                <!-- HU22 senal 3: entidades del NER estadistico -->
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
            <p class="error" role="alert">No se obtuvo transcripción.</p>
            @if (audioBlob()) {
              <!-- HU19: reintento de la etapa fallida conservando lo previo -->
              <div class="controls">
                <button class="btn btn-ia" (click)="reintentarTranscripcion()">
                  <app-icon name="refresh" [size]="18" />
                  Reintentar
                </button>
              </div>
            }
          }
          <div class="controls">
            <button
              class="btn btn-ia"
              (click)="generateHistoria()"
              [disabled]="!transcription() || generating()"
            >
              <app-icon name="neurology" [size]="20" />
              Generar historia clínica
            </button>
            <button class="btn btn-ghost" (click)="reset()">Nueva consulta</button>
            <button class="btn btn-ghost" (click)="goBack()">Volver al panel</button>
          </div>
        </section>
      }

      <!-- PASO 5: Generando historia (RAG + LLM) -->
      @if (step() === 'generando') {
        <section class="card center">
          <h2>
            <app-icon name="neurology" [size]="22" />
            Generando historia clínica...
          </h2>
          <div class="spinner"></div>
          <p class="status">
            RAG + Qwen2.5 están redactando la historia (puede tardar 1-3 minutos
            la primera vez)
          </p>
        </section>
      }

      <!-- PASO 7: Error en el procesamiento (HU08/HU18) -->
      @if (step() === 'error') {
        <section class="card center">
          <h2>
            <app-icon name="error" [size]="22" />
            Error en el procesamiento
          </h2>
          <p class="error alert-error" role="alert">{{ error() }}</p>
          <div class="controls">
            <button class="btn btn-ia" (click)="generateHistoria()">
              <app-icon name="refresh" [size]="18" />
              Reintentar
            </button>
            <button class="btn btn-ghost" (click)="step.set('resultado')">
              <app-icon name="description" [size]="18" />
              Ver transcripción
            </button>
            <button class="btn btn-ghost" (click)="irAlDetalle()">
              <app-icon name="open_in_new" [size]="18" />
              Abrir consulta
            </button>
            <button class="btn btn-ghost" (click)="reset()">Nueva consulta</button>
          </div>
        </section>
      }

      <!-- PASO 6: Historia clinica + FHIR -->
      @if (step() === 'historia' && historia()) {
        <section class="card">
          <h2>
            <app-icon name="clinical_notes" [size]="22" />
            Historia clínica generada
          </h2>

          <div class="fhir-chips">
            @for (item of fhirChips(); track item.type) {
              <span class="chip fhir">{{ item.label }}: {{ item.count }}</span>
            }
          </div>

          @if (historia()!.contenido.dudas?.length) {
            <!-- HU22 senal 2: dudas del LLM para revision manual -->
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

          <div class="historia">
            <div class="campo">
              <span class="etiqueta">Motivo de consulta</span>
              <p>{{ historia()!.contenido.motivo_consulta }}</p>
            </div>

            @if (historia()!.contenido.sintomas.length) {
              <div class="campo">
                <span class="etiqueta">Síntomas</span>
                <ul>
                  @for (s of historia()!.contenido.sintomas; track s) {
                    <li>{{ s }}</li>
                  }
                </ul>
              </div>
            }

            @if (historia()!.contenido.antecedentes.length) {
              <div class="campo">
                <span class="etiqueta">Antecedentes</span>
                <ul>
                  @for (a of historia()!.contenido.antecedentes; track a) {
                    <li>{{ a }}</li>
                  }
                </ul>
              </div>
            }

            @if (historia()!.contenido.examen_fisico) {
              <div class="campo">
                <span class="etiqueta">Examen físico</span>
                <p>{{ historia()!.contenido.examen_fisico }}</p>
              </div>
            }

            <div class="campo">
              <span class="etiqueta">Diagnóstico</span>
              <p class="dx">{{ historia()!.contenido.diagnostico || '—' }}</p>
            </div>

            <div class="campo">
              <span class="etiqueta">Tratamiento</span>
              <p>{{ historia()!.contenido.tratamiento || '—' }}</p>
            </div>

            <div class="campo">
              <span class="etiqueta">Seguimiento</span>
              <p>{{ historia()!.contenido.seguimiento || '—' }}</p>
            </div>

            @if (historia()!.contenido.alergias.length) {
              <div class="campo alergias">
                <span class="etiqueta etiqueta-alerta">
                  <app-icon name="warning" [size]="14" [fill]="true" />
                  Alergias
                </span>
                <p>{{ historia()!.contenido.alergias.join(', ') }}</p>
              </div>
            }
          </div>

          @if (historia()!.rag_context.length) {
            <details class="rag">
              <summary>Fuentes RAG utilizadas ({{ historia()!.rag_context.length }})</summary>
              <ul>
                @for (f of historia()!.rag_context; track f.id) {
                  <li>[{{ f.type }}] {{ f.title }} — relevancia {{ f.score }}</li>
                }
              </ul>
            </details>
          }

          <div class="controls">
            <!-- Fin del asistente: salida clara hacia la edicion/confirmacion -->
            <button class="btn" (click)="irAlDetalle()">
              <app-icon name="fact_check" [size]="18" />
              Revisar, confirmar y exportar
            </button>
            <button class="btn btn-ghost" (click)="step.set('resultado')">
              <app-icon name="record_voice_over" [size]="18" />
              Ver transcripción
            </button>
            <button class="btn btn-ghost" (click)="reset()">Nueva consulta</button>
            <button class="btn btn-ghost" (click)="goBack()">Volver al panel</button>
          </div>
        </section>
      }

      @if (error() && step() !== 'error') {
        <p class="error alert-error" role="alert">
          <app-icon name="error" [size]="16" /> {{ error() }}
        </p>
      }
    </div>
  `,
  styles: [
    `
      .page {
        max-width: 820px;
        display: flex;
        flex-direction: column;
        gap: var(--sp-4);
      }

      /* ── Asistente de pasos ─────────────────────────────── */
      .pasos {
        display: flex;
        list-style: none;
        margin: 0;
        padding: 0;
        gap: var(--sp-2);
        overflow-x: auto;
      }
      .pasos li {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        padding: 0.45rem 0.85rem;
        border-radius: var(--r-pill);
        background: var(--surface);
        border: 1px solid var(--line);
        color: var(--ink-500);
        font-size: var(--fs-sm);
        font-weight: 600;
        white-space: nowrap;
        transition: all 0.2s var(--ease);
      }
      .pasos li.activo {
        background: var(--primary-700);
        border-color: var(--primary-700);
        color: #fff;
        box-shadow: var(--shadow-2);
      }
      .pasos li.hecho {
        background: var(--accent-100);
        border-color: transparent;
        color: var(--accent-600);
      }
      .paso-marca {
        display: grid;
        place-items: center;
        min-width: 22px;
        height: 22px;
        border-radius: 50%;
        background: var(--line-soft);
        font-size: var(--fs-xs);
        font-weight: 700;
      }
      .pasos li.activo .paso-marca {
        background: rgba(255, 255, 255, 0.22);
      }
      .pasos li.hecho .paso-marca {
        background: transparent;
        color: var(--accent-600);
      }

      /* ── Encabezados de seccion ─────────────────────────── */
      h2 {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        margin: 0 0 var(--sp-4);
        font-size: var(--fs-lg);
        color: var(--ink-900);
      }
      h2 .material-symbols-outlined {
        color: var(--primary-600);
      }
      .center {
        text-align: center;
      }
      .center h2 {
        justify-content: center;
      }

      /* ── Formulario ─────────────────────────────────────── */
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
        gap: var(--sp-4);
      }
      .consentimiento {
        display: flex;
        max-width: 640px;
        margin: 0 auto var(--sp-3);
        text-align: left;
        flex-direction: row;
        align-items: flex-start;
        gap: var(--sp-3);
        font-size: var(--fs-sm);
        font-weight: 400;
        cursor: pointer;
        background: var(--surface-alt);
        border: 1px solid var(--line);
        border-radius: var(--r-sm);
        padding: var(--sp-3) var(--sp-4);
        color: var(--ink-700);
      }
      .consentimiento > span {
        display: block;
        line-height: 1.6;
      }
      .consentimiento app-icon {
        vertical-align: -3px;
        margin-right: var(--sp-1);
        color: var(--primary-600);
      }
      .consentimiento input {
        margin-top: 0.2rem;
        flex-shrink: 0;
      }
      .aviso-consent {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: var(--sp-2);
        max-width: 640px;
        margin: 0 auto var(--sp-3);
        font-size: var(--fs-sm);
        /* G2: tono informativo (no semáforo ámbar) — HU17 exige el literal visible */
        color: var(--ink-500);
        background: var(--surface-alt);
        border: 1px dashed var(--line);
        border-radius: var(--r-sm);
        padding: 0.6rem 0.9rem;
      }
      .paciente-ok {
        grid-column: 1 / -1;
        display: grid;
        grid-template-columns: auto 1fr;
        gap: var(--sp-1) var(--sp-3);
        align-items: center;
        font-size: var(--fs-sm);
        line-height: 1.6;
        color: var(--success-700);
        background: var(--success-100);
        border: 1px solid #bbf7d0;
        border-left: 4px solid var(--success-700);
        border-radius: var(--r-sm);
        padding: 0.75rem 0.9rem;
      }
      .paciente-ok app-icon {
        grid-row: span 2;
        align-self: center;
      }
      .paciente-ok .material-symbols-outlined {
        font-size: 22px;
      }
      .paciente-ok-nota {
        grid-column: 2;
        color: var(--ink-700);
        font-size: var(--fs-xs);
      }
      .buscar-fila {
        grid-column: 1 / -1;
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        flex-wrap: wrap;
      }
      .msg-busqueda {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-1);
        font-size: var(--fs-sm);
        color: var(--warning-700);
      }
      .acciones-form {
        grid-column: 1 / -1;
        display: flex;
        gap: var(--sp-3);
        flex-wrap: wrap;
      }

      /* ── Grabacion ──────────────────────────────────────── */
      .timer {
        font-size: clamp(2.5rem, 8vw, 3.5rem);
        font-variant-numeric: tabular-nums;
        font-weight: 700;
        color: var(--ink-400);
        margin: var(--sp-4) 0 var(--sp-2);
        letter-spacing: 0.02em;
      }
      .timer.active {
        color: var(--danger-700);
      }
      .status {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: var(--sp-2);
        color: var(--ink-700);
        min-height: 1.5rem;
        margin: 0 0 var(--sp-4);
        font-weight: 500;
      }
      .punto-rojo {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: var(--danger-700);
        animation: pulso 1s ease-in-out infinite;
      }
      @keyframes pulso {
        50% {
          opacity: 0.35;
        }
      }
      .btn-record {
        background: var(--danger-700);
        padding: 0.75rem 1.6rem;
        font-size: var(--fs-lg);
      }
      .btn-record:hover {
        background: #991b1b;
      }
      .btn-stop {
        background: var(--ink-900);
      }
      .btn-stop:hover {
        background: var(--ink-700);
      }
      .btn-ia {
        background: var(--accent-600);
      }
      .btn-ia:hover {
        background: #095f57;
      }

      /* ── Controles generales ────────────────────────────── */
      .controls {
        display: flex;
        gap: var(--sp-3);
        justify-content: center;
        flex-wrap: wrap;
        margin-top: var(--sp-5);
      }

      /* ── Transcripcion ──────────────────────────────────── */
      .transcript {
        background: var(--surface-alt);
        border: 1px solid var(--line);
        border-radius: var(--r-sm);
        padding: var(--sp-4);
        line-height: 1.9;
        white-space: pre-wrap;
        text-align: left;
        margin: 0 0 var(--sp-4);
        font-size: var(--fs-md);
      }
      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: var(--sp-2);
        margin-bottom: var(--sp-3);
        justify-content: center;
      }
      /* HU22: leyenda de entidades de baja confianza */
      .legend.bajas {
        align-items: center;
      }
      .legend.bajas .etiqueta {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-1);
        color: var(--warning-700, #b45309);
        font-weight: 600;
        font-size: var(--fs-sm);
      }
      .chip-baja {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-1);
        background: var(--warning-100, #fef3c7);
        border: 1px solid #fde68a;
        color: var(--warning-700, #b45309);
      }
      .chip-baja .material-symbols-outlined {
        font-size: 13px;
      }
      .ent-baja {
        border-bottom: 2px dotted #d97706;
      }

      /* ── R01: edicion de la transcripcion en el paso 4 ───── */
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
      .edit-acciones {
        display: flex;
        gap: var(--sp-2);
        justify-content: flex-end;
        margin-top: var(--sp-2);
      }
      .edit-acciones .btn {
        padding: 0.5rem 1.2rem;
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

      /* ── Historia ───────────────────────────────────────── */
      .fhir-chips {
        display: flex;
        flex-wrap: wrap;
        gap: var(--sp-2);
        justify-content: center;
        margin-bottom: var(--sp-4);
      }
      .chip.fhir {
        background: var(--primary-100);
        color: var(--primary-800);
        font-size: var(--fs-sm);
      }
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
      }
      .campo p {
        margin: var(--sp-1) 0 0;
        line-height: 1.6;
      }
      .campo ul {
        margin: var(--sp-1) 0 0;
        padding-left: 1.2rem;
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
      .etiqueta-alerta {
        color: var(--warning-700);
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
      .rag {
        margin-top: var(--sp-4);
        font-size: var(--fs-sm);
        color: var(--ink-500);
        text-align: left;
      }
      .rag summary {
        cursor: pointer;
        font-weight: 600;
      }
      .rag ul {
        padding-left: 1.2rem;
      }

      /* ── Movil ──────────────────────────────────────────── */
      @media (max-width: 640px) {
        .acciones-form .btn,
        .controls .btn {
          width: 100%;
        }
        .pasos li {
          padding: 0.4rem 0.6rem;
        }
        .paso-label {
          display: none;
        }
        .pasos li.activo .paso-label {
          display: inline;
        }
      }
    `,
  ],
})
export class GrabacionComponent {
  readonly PASOS = PASOS;

  private readonly fb = inject(FormBuilder);
  private readonly consultas = inject(ConsultaService);
  private readonly pacientes = inject(PacienteService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly audio = inject(AudioService);

  readonly step = signal<Step>('paciente');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly transcription = signal<string | null>(null);
  /** HU19: audio capturado, conservado para reintentar la transcripcion. */
  readonly audioBlob = signal<Blob | null>(null);
  /** HU19: intentos consecutivos fallidos de cada etapa. */
  private intentosTranscripcion = 0;
  private intentosGeneracion = 0;
  readonly entities = signal<Entity[]>([]);
  readonly generating = signal(false);
  readonly historia = signal<HistoriaGenerada | null>(null);

  /** R01: edicion manual de la transcripcion dentro del paso 4. */
  readonly editandoTranscripcion = signal(false);
  readonly transcripcionDraft = signal('');
  readonly transcripcionSaving = signal(false);
  readonly transcripcionError = signal<string | null>(null);
  /** HU22 senal 1: confianza ASR devuelta por el servidor. */
  readonly consultaConfianzaAsr = signal<number | null>(null);

  /** HU: paciente existente reutilizado (2a cita) o llegado por ?patient_id=. */
  readonly pacienteExistente = signal<Patient | null>(null);
  /** G7: avisa en el paso 2 que se reutilizó el paciente del 409 (no fue silencioso). */
  readonly avisoReutilizado = signal(false);
  readonly msgBusqueda = signal<string | null>(null);

  /** Indice del paso activo en el asistente visual. */
  readonly faseIndex = computed(() => {
    const s = this.step();
    if (s === 'paciente') return 0;
    if (s === 'grabacion') return 1;
    // "Transcribiendo..." ya pertenece al paso Transcripcion, no a Grabacion
    if (s === 'procesando' || s === 'resultado') return 2;
    return 3; // generando | historia | error
  });

  constructor() {
    // Enlace "Nueva consulta" desde la ficha del paciente (?patient_id=X)
    const pid = Number(this.route.snapshot.queryParamMap.get('patient_id'));
    if (pid) {
      void this.pacientes
        .get(pid)
        .then((p) => {
          this.pacienteExistente.set(p);
          this.rellenarCampos(p);
        })
        .catch(() => this.error.set('No se pudo cargar el paciente indicado'));
    }
  }

  /** Conteo de recursos FHIR por tipo, con etiqueta en espanol. */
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

  /** Conteo de entidades por tipo para la leyenda. */
  readonly legend = computed(() => contarEntidades(this.entities()));

  /** HU07: si alguna posicion es invalida o solapada, no hay resaltado fiable. */
  readonly resaltadoOk = computed(() =>
    posicionesValidas(this.transcription() ?? '', this.entities())
  );

  /** Transcripcion con entidades resaltadas (HTML escapado). */
  readonly highlightedHtml = computed(() =>
    resaltarTranscripcion(this.transcription() ?? '', this.entities(), true)
  );

  /** HU22 senal 1: confianza ASR por debajo del umbral (-1.0). */
  readonly bajaConfianzaAsr = computed(() => {
    const c = this.consultaConfianzaAsr();
    return typeof c === 'number' && c < -1.0;
  });

  /** HU22 senal 3: entidades del NER estadistico (baja confianza). */
  readonly entidadesBajas = computed(() =>
    this.entities().filter((e) => e.confianza === 'baja')
  );

  private consultaId: number | null = null;

  readonly patientForm = this.fb.nonNullable.group({
    first_name: ['', Validators.required],
    last_name: ['', Validators.required],
    dni: ['', [Validators.required, Validators.minLength(8)]],
    birth_date: ['', Validators.required],
    sex: ['F', Validators.required],
  });

  /**
   * HU17: consentimiento informado. Se marca en el paso 2 (justo antes
   * de iniciar la captura) y habilita el boton "Iniciar grabacion".
   */
  readonly consent = signal(false);

  async startRecording(): Promise<void> {
    // HU16: sin datos obligatorios no avanza. Con paciente ya registrado
    // (?patient_id= o busqueda por DNI) los campos no se piden de nuevo.
    if (!this.pacienteExistente() && this.patientForm.invalid) {
      this.error.set('Complete los datos obligatorios del paciente');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      let patient = this.pacienteExistente();
      if (!patient) {
        const data = this.patientForm.getRawValue();
        try {
          patient = await this.pacientes.createPatient({
            first_name: data.first_name,
            last_name: data.last_name,
            dni: data.dni,
            birth_date: data.birth_date,
            sex: data.sex as 'M' | 'F',
          });
        } catch (err: any) {
          // DNI ya registrado (2a cita): reutiliza el paciente existente
          if (err?.status === 409) {
            const existente = await this.buscarPorDni(data.dni.trim());
            if (!existente) throw err;
            patient = existente;
            this.pacienteExistente.set(existente);
            // G7: la reutilizacion ya no es silenciosa (se avisa en el paso 2)
            this.avisoReutilizado.set(true);
          } else {
            throw err;
          }
        }
      }
      // HU16: asocia el paciente a la consulta activa; el consentimiento
      // (HU17) se registra en el servidor al pulsar "Iniciar grabacion".
      const consulta = await this.consultas.createConsulta(patient.id, false);
      this.consultaId = consulta.id;
      // HU16: el paso 1 solo crea paciente/consulta; el audio se pide en el paso 2 (HU02)
      this.step.set('grabacion');
    } catch (err: any) {
      this.error.set(mensajeDeError(err, 'No se pudo iniciar la consulta'));
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * HU02 + HU17: registra la aceptacion del consentimiento (esc. 1 del
   * criterio), pide permisos de micrófono y arranca la grabación.
   * Sin permiso se muestra el literal del criterio de aceptación.
   */
  async iniciarAudio(): Promise<void> {
    if (!this.consent() || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    // HU17 esc.1: el sistema registra la aceptacion del consentimiento
    if (this.consultaId) {
      try {
        await this.consultas.updateConsulta(this.consultaId, {
          consentimiento: true,
        });
      } catch (err: any) {
        this.error.set(
          mensajeDeError(err, 'No se pudo registrar el consentimiento')
        );
        this.busy.set(false);
        return;
      }
    }
    try {
      await this.audio.start();
    } catch {
      this.error.set('Se requieren permisos de micrófono para iniciar la grabación');
    } finally {
      this.busy.set(false);
    }
  }

  /** Busca un paciente existente por DNI (evita el 409 de DNI duplicado). */
  async buscarPaciente(): Promise<void> {
    const dni = this.patientForm.controls.dni.value.trim();
    if (dni.length < 8) return;
    this.busy.set(true);
    this.error.set(null);
    this.msgBusqueda.set(null);
    try {
      const existente = await this.buscarPorDni(dni);
      if (existente) {
        this.pacienteExistente.set(existente);
        this.rellenarCampos(existente);
      } else {
        this.msgBusqueda.set(
          'No existe paciente con ese DNI — se registrará como nuevo paciente'
        );
      }
    } catch (err: any) {
      this.error.set(mensajeDeError(err, 'No se pudo buscar el paciente'));
    } finally {
      this.busy.set(false);
    }
  }

  private async buscarPorDni(dni: string): Promise<Patient | null> {
    const lista = await this.pacientes.list();
    return lista.find((p) => p.dni === dni) ?? null;
  }

  private rellenarCampos(p: Patient): void {
    this.patientForm.patchValue({
      first_name: p.first_name,
      last_name: p.last_name,
      birth_date: p.birth_date,
      sex: p.sex,
    });
  }

  cambiarPaciente(): void {
    this.pacienteExistente.set(null);
    this.msgBusqueda.set(null);
    this.error.set(null);
  }

  edadPaciente(): string {
    const p = this.pacienteExistente();
    if (!p) return '';
    const nacimiento = new Date(p.birth_date);
    const hoy = new Date();
    let anios = hoy.getFullYear() - nacimiento.getFullYear();
    const m = hoy.getMonth() - nacimiento.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nacimiento.getDate())) anios--;
    return `${anios} años`;
  }

  async finishRecording(): Promise<void> {
    const audioBlob = await this.audio.stop();
    if (!this.consultaId) return;
    // HU19: se conserva el audio para poder reintentar la etapa fallida
    this.audioBlob.set(audioBlob);
    await this.subirTranscripcion();
  }

  /** HU19: reejecuta la etapa fallida conservando la informacion previa. */
  reintentarTranscripcion(): void {
    if (!this.consultaId || !this.audioBlob()) return;
    void this.subirTranscripcion();
  }

  private async subirTranscripcion(): Promise<void> {
    const audioBlob = this.audioBlob();
    if (!this.consultaId || !audioBlob) return;

    this.step.set('procesando');
    this.error.set(null);
    try {
      const consulta = await this.consultas.uploadAudio(this.consultaId, audioBlob);
      this.transcription.set(consulta.transcription);
      this.consultaConfianzaAsr.set(consulta.confianza_asr ?? null);
      // Pipeline NER: resalta sintomas, condiciones, medicamentos y alergias
      try {
        const ner = await this.consultas.getEntities(this.consultaId);
        this.entities.set(ner.entities);
      } catch {
        this.entities.set([]); // el NER es opcional: no bloquea el flujo
      }
      this.intentosTranscripcion = 0;
      this.step.set('resultado');
    } catch (err: any) {
      this.intentosTranscripcion++;
      // HU19: 2o fallo -> literal del criterio; se conserva lo disponible
      this.error.set(
        this.intentosTranscripcion >= 2
          ? 'No fue posible completar el procesamiento, intente nuevamente más tarde'
          : (mensajeDeError(err, 'Error al transcribir el audio'))
      );
      this.step.set('resultado');
    }
  }

  /** Genera la historia clinica con RAG + Qwen2.5 (puede tardar 1-3 min). */
  async generateHistoria(): Promise<void> {
    if (!this.consultaId || this.generating()) return;
    this.generating.set(true);
    this.error.set(null);
    this.step.set('generando');
    try {
      const result = await this.consultas.generateHistoria(this.consultaId);
      this.historia.set(result);
      this.intentosGeneracion = 0;
      this.step.set('historia');
    } catch (err: any) {
      const detail = mensajeDeError(err, 'Error al generar la historia clinica');
      this.intentosGeneracion++;
      // HU19: 2o fallo consecutivo -> literal del criterio de la tesis
      this.error.set(
        this.intentosGeneracion >= 2
          ? 'No fue posible completar el procesamiento, intente nuevamente más tarde'
          : detail
      );
      // HU08/HU18: estado "Error en el procesamiento" con opcion de reintentar
      this.step.set('error');
    } finally {
      this.generating.set(false);
    }
  }

  reset(): void {
    this.audio.reset();
    this.transcription.set(null);
    this.audioBlob.set(null);
    this.intentosTranscripcion = 0;
    this.intentosGeneracion = 0;
    this.entities.set([]);
    this.historia.set(null);
    this.editandoTranscripcion.set(false);
    this.transcripcionDraft.set('');
    this.transcripcionError.set(null);
    this.consultaConfianzaAsr.set(null);
    this.consultaId = null;
    this.pacienteExistente.set(null);
    this.avisoReutilizado.set(false);
    this.msgBusqueda.set(null);
    this.patientForm.reset({ first_name: '', last_name: '', dni: '', birth_date: '', sex: 'F' });
    this.consent.set(false);
    this.step.set('paciente');
  }

  /** M2 (UX): salida del paso 2 sin grabar; si ya hay audio se confirma. */
  cancelarCaptura(): void {
    if (this.audio.state() !== 'idle') {
      const seguro = window.confirm(
        'Se abandonará la grabación en curso y la consulta quedará pendiente. ¿Continuar?'
      );
      if (!seguro) return;
    }
    this.goBack();
  }

  goBack(): void {
    this.audio.reset();
    this.router.navigate(['/dashboard']);
  }

  /** R01: sale del asistente hacia la vista de revision/confirmacion. */
  irAlDetalle(): void {
    if (!this.consultaId) return;
    this.audio.reset();
    this.router.navigate(['/consultas', this.consultaId]);
  }

  /** R01: entra en modo edicion de la transcripcion (paso 4). */
  editarTranscripcion(): void {
    this.transcripcionDraft.set(this.transcription() ?? '');
    this.transcripcionError.set(null);
    this.editandoTranscripcion.set(true);
  }

  cancelarTranscripcion(): void {
    this.editandoTranscripcion.set(false);
    this.transcripcionError.set(null);
  }

  /**
   * R01: guarda la correccion del medico. Las entidades se recalculan
   * en el servidor, por lo que se vuelven a pedir tras guardar.
   */
  async guardarTranscripcion(): Promise<void> {
    const texto = this.transcripcionDraft().trim();
    if (!texto) {
      this.transcripcionError.set('La transcripción no puede quedar vacía');
      return;
    }
    if (!this.consultaId) return;
    this.transcripcionSaving.set(true);
    this.transcripcionError.set(null);
    try {
      const consulta = await this.consultas.updateTranscripcion(this.consultaId, texto);
      this.transcription.set(consulta.transcription);
      this.consultaConfianzaAsr.set(consulta.confianza_asr ?? null);
      this.editandoTranscripcion.set(false);
      try {
        const ner = await this.consultas.getEntities(this.consultaId);
        this.entities.set(ner.entities);
      } catch {
        // sin entidades nuevas: se conservan las actuales
      }
    } catch (err: unknown) {
      this.transcripcionError.set(
        mensajeDeError(err, 'No se pudo guardar la transcripción')
      );
    } finally {
      this.transcripcionSaving.set(false);
    }
  }
}
