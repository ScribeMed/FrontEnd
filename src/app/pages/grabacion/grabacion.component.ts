import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AudioService, RecordingState } from '../../core/audio.service';
import { ConsultaService, Entity, HistoriaGenerada } from '../../core/consulta.service';
import { PacienteService, Patient } from '../../core/paciente.service';

type Step =
  | 'paciente'
  | 'grabacion'
  | 'procesando'
  | 'resultado'
  | 'generando'
  | 'historia';

@Component({
  selector: 'app-grabacion',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="page">
      <header>
        <h1>ScribeMed — Nueva consulta</h1>
        <button class="back" (click)="goBack()">Volver</button>
      </header>

      <main>
        <!-- PASO 1: Datos del paciente -->
        @if (step() === 'paciente') {
          <section class="card">
            <h2>1. Datos del paciente</h2>
            <form [formGroup]="patientForm" (ngSubmit)="startRecording()" class="grid">
              @if (pacienteExistente()) {
                <!-- Paciente de una cita anterior: se crea una 2a consulta -->
                <div class="paciente-ok">
                  ✅ <strong>Paciente existente</strong>:
                  {{ pacienteExistente()!.last_name }},
                  {{ pacienteExistente()!.first_name }} — DNI
                  {{ pacienteExistente()!.dni }} · {{ edadPaciente() }}
                  <br />
                  Se creará una <strong>nueva consulta</strong> para este paciente
                  (quedará agrupada en su historial).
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
                    class="secundario"
                    (click)="buscarPaciente()"
                    [disabled]="busy() || patientForm.controls.dni.value.length < 8"
                  >
                    🔍 Buscar paciente por DNI
                  </button>
                  @if (msgBusqueda()) {
                    <span class="msg-busqueda">{{ msgBusqueda() }}</span>
                  }
                </div>
              }

              <!-- HU17: consentimiento informado (atestado por el medico) -->
              <label class="consentimiento">
                <input type="checkbox" formControlName="consent" />
                <span>
                  El paciente brindó <strong>consentimiento verbal</strong> para la
                  grabación (el médico da fe de la aceptación del paciente)
                </span>
              </label>
              @if (patientForm.controls.consent.invalid) {
                <p class="aviso-consent">
                  Se requiere consentimiento del paciente para iniciar la captura de audio
                </p>
              }

              <div class="acciones-form">
                <button
                  type="submit"
                  [disabled]="
                    busy() ||
                    (pacienteExistente()
                      ? patientForm.controls.consent.invalid
                      : patientForm.invalid)
                  "
                >
                  Iniciar grabación
                </button>
                @if (pacienteExistente()) {
                  <button
                    type="button"
                    class="secundario"
                    (click)="cambiarPaciente()"
                    [disabled]="busy()"
                  >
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
            <h2>2. Grabación de la consulta</h2>
            <div class="timer" [class.active]="audio.state() === 'recording'">
              {{ audio.formattedTime }}
            </div>
            <p class="status">
              @switch (audio.state()) {
                @case ('recording') { 🔴 Grabando... }
                @case ('paused') { ⏸️ Pausado }
                @default { Listo para grabar }
              }
            </p>
            <div class="controls">
              @if (audio.state() === 'idle') {
                <button (click)="audio.start()">▶ Iniciar</button>
              }
              @if (audio.state() === 'recording') {
                <button (click)="audio.pause()">⏸ Pausar</button>
                <button class="stop" (click)="finishRecording()">■ Detener</button>
              }
              @if (audio.state() === 'paused') {
                <button (click)="audio.resume()">▶ Reanudar</button>
                <button class="stop" (click)="finishRecording()">■ Detener</button>
              }
            </div>
          </section>
        }

        <!-- PASO 3: Procesando -->
        @if (step() === 'procesando') {
          <section class="card center">
            <h2>Transcribiendo...</h2>
            <div class="spinner"></div>
            <p class="status">Whisper esta procesando el audio (esto puede tardar unos segundos)</p>
          </section>
        }

        <!-- PASO 4: Resultado -->
        @if (step() === 'resultado') {
          <section class="card">
            <h2>3. Transcripción + entidades detectadas</h2>
            @if (transcription()) {
              @if (entities().length > 0) {
                <div class="legend">
                  @for (item of legend(); track item.label) {
                    <span class="chip" [class]="'chip ent-' + item.label.toLowerCase()">
                      {{ item.name }}: {{ item.count }}
                    </span>
                  }
                </div>
              }
              <p class="transcript" [innerHTML]="highlightedHtml()"></p>
            } @else {
              <p class="error">No se obtuvo transcripcion.</p>
            }
            <div class="controls">
              <button
                class="primary"
                (click)="generateHistoria()"
                [disabled]="!transcription() || generating()"
              >
                🧠 Generar historia clínica
              </button>
              <button (click)="reset()">Nueva consulta</button>
              <button class="stop" (click)="goBack()">Volver al panel</button>
            </div>
          </section>
        }

        <!-- PASO 5: Generando historia (RAG + LLM) -->
        @if (step() === 'generando') {
          <section class="card center">
            <h2>Generando historia clínica...</h2>
            <div class="spinner"></div>
            <p class="status">
              RAG + Qwen2.5 están redactando la historia (puede tardar 1-3 minutos
              la primera vez)
            </p>
          </section>
        }

        <!-- PASO 6: Historia clinica + FHIR -->
        @if (step() === 'historia' && historia()) {
          <section class="card">
            <h2>4. Historia clínica generada</h2>

            <div class="fhir-chips">
              @for (item of fhirChips(); track item.type) {
                <span class="chip fhir">{{ item.label }}: {{ item.count }}</span>
              }
            </div>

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
                  <span class="etiqueta">⚠ Alergias</span>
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
              <button (click)="step.set('resultado')">Ver transcripción</button>
              <button (click)="reset()">Nueva consulta</button>
              <button class="stop" (click)="goBack()">Volver al panel</button>
            </div>
          </section>
        }

        @if (error()) {
          <p class="error">{{ error() }}</p>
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
      .back {
        padding: 0.4rem 0.9rem;
        border: 0;
        border-radius: 6px;
        background: #fff;
        color: #1a5fb4;
        cursor: pointer;
      }
      main {
        max-width: 720px;
        margin: 2rem auto;
        padding: 0 1rem;
      }
      .card {
        background: #fff;
        border-radius: 12px;
        padding: 1.5rem 2rem;
        box-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
      }
      .center {
        text-align: center;
      }
      h2 {
        margin-top: 0;
        color: #1a5fb4;
      }
      .grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 1rem;
      }
      .consentimiento {
        grid-column: 1 / -1;
        flex-direction: row;
        align-items: flex-start;
        gap: 0.6rem;
        font-size: 0.9rem;
        cursor: pointer;
        background: #f8f9fc;
        border: 1px solid #dde;
        border-radius: 8px;
        padding: 0.7rem 0.9rem;
      }
      .consentimiento input {
        width: 1.1rem;
        height: 1.1rem;
        margin-top: 0.15rem;
        accent-color: #1a5fb4;
        flex-shrink: 0;
      }
      .aviso-consent {
        grid-column: 1 / -1;
        margin: 0;
        font-size: 0.85rem;
        color: #e65100;
        background: #fff3e0;
        border: 1px solid #ffcc80;
        border-radius: 8px;
        padding: 0.6rem 0.9rem;
      }
      .paciente-ok {
        grid-column: 1 / -1;
        font-size: 0.95rem;
        line-height: 1.6;
        color: #1b5e20;
        background: #e8f5e9;
        border: 1px solid #a5d6a7;
        border-left: 4px solid #2e7d32;
        border-radius: 8px;
        padding: 0.75rem 0.9rem;
      }
      .buscar-fila {
        grid-column: 1 / -1;
        display: flex;
        align-items: center;
        gap: 0.8rem;
        flex-wrap: wrap;
      }
      .msg-busqueda {
        font-size: 0.85rem;
        color: #e65100;
      }
      .acciones-form {
        grid-column: 1 / -1;
        display: flex;
        gap: 0.8rem;
      }
      button.secundario {
        background: #fff;
        color: #1a5fb4;
        border: 1px solid #1a5fb4;
      }
      label {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        font-size: 0.85rem;
        color: #334;
      }
      input,
      select {
        padding: 0.6rem;
        border: 1px solid #ccd;
        border-radius: 8px;
        font-size: 0.95rem;
      }
      button {
        padding: 0.7rem 1.2rem;
        background: #1a5fb4;
        color: #fff;
        border: 0;
        border-radius: 8px;
        font-size: 1rem;
        cursor: pointer;
      }
      button:disabled {
        opacity: 0.6;
      }
      .stop {
        background: #c0392b;
      }
      .timer {
        font-size: 3.5rem;
        font-variant-numeric: tabular-nums;
        color: #667;
        margin: 1rem 0;
      }
      .timer.active {
        color: #c0392b;
      }
      .status {
        color: #334;
        min-height: 1.4rem;
      }
      .controls {
        display: flex;
        gap: 1rem;
        justify-content: center;
        margin-top: 1rem;
      }
      .transcript {
        background: #f8f9fc;
        border: 1px solid #dde;
        border-radius: 8px;
        padding: 1rem;
        line-height: 1.8;
        white-space: pre-wrap;
        text-align: left;
      }
      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 0.8rem;
        justify-content: center;
      }
      .chip {
        font-size: 0.75rem;
        padding: 0.2rem 0.6rem;
        border-radius: 999px;
        background: #eee;
        color: #333;
      }
      .ent {
        padding: 0.1rem 0.3rem;
        border-radius: 4px;
        font-weight: 600;
      }
      .ent-symptom {
        background: #ffe0b2;
        color: #e65100;
      }
      .ent-condition {
        background: #ffcdd2;
        color: #b71c1c;
      }
      .ent-medication {
        background: #e1bee7;
        color: #6a1b9a;
      }
      .ent-allergy {
        background: #ff8a80;
        color: #7f0000;
      }
      .ent-section {
        background: #bbdefb;
        color: #0d47a1;
      }
      .ent-per,
      .ent-misc,
      .ent-loc {
        background: #c8e6c9;
        color: #1b5e20;
      }
      button.primary {
        background: #2e7d32;
      }
      .fhir-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        justify-content: center;
        margin-bottom: 1rem;
      }
      .chip.fhir {
        background: #e3f2fd;
        color: #0d47a1;
        font-size: 0.8rem;
      }
      .historia {
        display: flex;
        flex-direction: column;
        gap: 0.9rem;
        text-align: left;
      }
      .campo {
        background: #f8f9fc;
        border: 1px solid #dde;
        border-radius: 8px;
        padding: 0.7rem 0.9rem;
      }
      .campo p {
        margin: 0.3rem 0 0;
        line-height: 1.5;
      }
      .campo ul {
        margin: 0.3rem 0 0;
        padding-left: 1.2rem;
      }
      .etiqueta {
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #1a5fb4;
      }
      .campo p.dx {
        font-weight: 700;
        color: #b71c1c;
        font-size: 1.05rem;
      }
      .campo.alergias {
        background: #fff3e0;
        border-color: #ffcc80;
      }
      .campo.alergias .etiqueta {
        color: #e65100;
      }
      .rag {
        margin-top: 1rem;
        font-size: 0.85rem;
        color: #556;
        text-align: left;
      }
      .rag summary {
        cursor: pointer;
      }
      .rag ul {
        padding-left: 1.2rem;
      }
      .error {
        color: #c0392b;
        text-align: center;
      }
      .spinner {
        width: 48px;
        height: 48px;
        margin: 1rem auto;
        border: 5px solid #dde;
        border-top-color: #1a5fb4;
        border-radius: 50%;
        animation: spin 0.9s linear infinite;
      }
      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }
    `,
  ],
})
export class GrabacionComponent {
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
  readonly entities = signal<Entity[]>([]);
  readonly generating = signal(false);
  readonly historia = signal<HistoriaGenerada | null>(null);

  /** HU: paciente existente reutilizado (2a cita) o llegado por ?patient_id=. */
  readonly pacienteExistente = signal<Patient | null>(null);
  readonly msgBusqueda = signal<string | null>(null);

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
  readonly legend = computed(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const e of this.entities()) {
      const current = counts.get(e.label) ?? { name: e.label_name, count: 0 };
      current.count++;
      counts.set(e.label, current);
    }
    return [...counts.entries()].map(([label, v]) => ({ label, ...v }));
  });

  /** Transcripcion con entidades resaltadas (HTML escapado). */
  readonly highlightedHtml = computed(() => {
    const text = this.transcription() ?? '';
    const ents = [...this.entities()].sort((a, b) => a.start - b.start);
    let html = '';
    let pos = 0;
    for (const e of ents) {
      if (e.start < pos || e.end > text.length) continue; // solapados o invalidos
      html += this.escapeHtml(text.slice(pos, e.start));
      html += `<span class="ent ent-${e.label.toLowerCase()}">${this.escapeHtml(
        text.slice(e.start, e.end)
      )}</span>`;
      pos = e.end;
    }
    html += this.escapeHtml(text.slice(pos));
    return html;
  });

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private consultaId: number | null = null;

  readonly patientForm = this.fb.nonNullable.group({
    first_name: ['', Validators.required],
    last_name: ['', Validators.required],
    dni: ['', [Validators.required, Validators.minLength(8)]],
    birth_date: ['', Validators.required],
    sex: ['F', Validators.required],
    // HU17: sin consentimiento marcado el formulario es invalido
    consent: [false, Validators.requiredTrue],
  });

  async startRecording(): Promise<void> {
    const consent = this.patientForm.controls.consent.value;
    if (this.pacienteExistente()) {
      if (this.patientForm.controls.consent.invalid) return;
    } else if (this.patientForm.invalid) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      let patient = this.pacienteExistente();
      if (!patient) {
        const data = this.patientForm.getRawValue();
        try {
          patient = await this.consultas.createPatient({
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
          } else {
            throw err;
          }
        }
      }
      const consulta = await this.consultas.createConsulta(patient.id, consent);
      this.consultaId = consulta.id;
      await this.audio.start();
      this.step.set('grabacion');
    } catch (err: any) {
      this.error.set(err?.error?.detail ?? 'No se pudo iniciar la consulta');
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
      this.error.set(err?.error?.detail ?? 'No se pudo buscar el paciente');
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

    this.step.set('procesando');
    this.error.set(null);
    try {
      const consulta = await this.consultas.uploadAudio(this.consultaId, audioBlob);
      this.transcription.set(consulta.transcription);
      // Pipeline NER: resalta sintomas, condiciones, medicamentos y alergias
      try {
        const ner = await this.consultas.getEntities(this.consultaId);
        this.entities.set(ner.entities);
      } catch {
        this.entities.set([]); // el NER es opcional: no bloquea el flujo
      }
      this.step.set('resultado');
    } catch (err: any) {
      this.error.set(err?.error?.detail ?? 'Error al transcribir el audio');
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
      this.step.set('historia');
    } catch (err: any) {
      const detail =
        err?.error?.detail ?? 'Error al generar la historia clinica';
      this.error.set(
        typeof detail === 'string' ? detail : JSON.stringify(detail)
      );
      this.step.set('resultado');
    } finally {
      this.generating.set(false);
    }
  }

  reset(): void {
    this.audio.reset();
    this.transcription.set(null);
    this.entities.set([]);
    this.historia.set(null);
    this.consultaId = null;
    this.pacienteExistente.set(null);
    this.msgBusqueda.set(null);
    this.patientForm.reset({ first_name: '', last_name: '', dni: '', birth_date: '', sex: 'F', consent: false });
    this.step.set('paciente');
  }

  goBack(): void {
    this.audio.reset();
    this.router.navigate(['/dashboard']);
  }
}
