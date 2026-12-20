import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  AuditEntry,
  Consulta,
  ConsultaService,
  Entity,
  HistoriaGenerada,
} from '../../core/consulta.service';

type Tab = 'transcripcion' | 'historia' | 'fhir';

@Component({
  selector: 'app-consulta-detalle',
  standalone: true,
  imports: [RouterLink, DatePipe],
  template: `
    <div class="page">
      <header>
        <h1>ScribeMed — Consulta #{{ consultaId }}</h1>
        <nav>
          <a routerLink="/dashboard">Panel</a>
          <a routerLink="/pacientes">Pacientes</a>
        </nav>
      </header>

      <main>
        @if (loading()) {
          <div class="card center"><div class="spinner"></div><p>Cargando...</p></div>
        } @else if (error()) {
          <div class="card"><p class="error">{{ error() }}</p></div>
        } @else {
          <!-- Cabecera -->
          <section class="card cabecera">
            <div>
              <span class="etiqueta">Estado</span>
              <p>
                <span class="badge" [class]="'badge ' + (consulta()?.status ?? '')">
                  {{ consulta()?.status }}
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
              📝 Transcripción
            </button>
            <button [class.active]="tab() === 'historia'" (click)="cargarHistoria()">
              🩺 Historia clínica
            </button>
            <button [class.active]="tab() === 'fhir'" (click)="cargarHistoria('fhir')">
              🔗 JSON FHIR
            </button>
          </div>

          <!-- TAB 1: Transcripcion + entidades -->
          @if (tab() === 'transcripcion') {
            <section class="card">
              @if (consulta()?.transcription) {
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
                <p class="empty">Esta consulta aun no tiene transcripcion.</p>
              }
            </section>
          }

          <!-- TAB 2: Historia clinica -->
          @if (tab() === 'historia') {
            @if (loadingHistoria()) {
              <div class="card center"><div class="spinner"></div><p>Cargando historia...</p></div>
            } @else if (historia()) {
              <section class="card">
                <div class="barra">
                  <span class="etiqueta">Historia clínica generada</span>
                  <div>
                    <button class="secundario" (click)="descargarPdf()" [disabled]="pdfLoading()">
                      {{ pdfLoading() ? 'Generando...' : '📄 Descargar PDF' }}
                    </button>
                    <button class="secundario" (click)="backupDrive()" [disabled]="pdfLoading()">
                      ☁️ Backup Drive
                    </button>
                  </div>
                </div>
                @if (pdfMsg()) {
                  <p class="ok">{{ pdfMsg() }}</p>
                }
                <div class="fhir-chips">
                  @for (item of fhirChips(); track item.type) {
                    <span class="chip fhir">{{ item.label }}: {{ item.count }}</span>
                  }
                </div>
                <div class="historia">
                  <div class="campo">
                    <span class="etiqueta">Motivo de consulta</span>
                    <p>{{ historia()!.contenido.motivo_consulta || '—' }}</p>
                  </div>
                  @if (historia()!.contenido.sintomas?.length) {
                    <div class="campo">
                      <span class="etiqueta">Síntomas</span>
                      <ul>
                        @for (s of historia()!.contenido.sintomas; track s) {
                          <li>{{ s }}</li>
                        }
                      </ul>
                    </div>
                  }
                  @if (historia()!.contenido.antecedentes?.length) {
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
                  @if (historia()!.contenido.alergias?.length) {
                    <div class="campo alergias">
                      <span class="etiqueta">⚠ Alergias</span>
                      <p>{{ historia()!.contenido.alergias.join(', ') }}</p>
                    </div>
                  }
                </div>

                <!-- HU21 + HU20: validacion clinica y guardado definitivo -->
                <div class="validacion">
                  <span class="etiqueta">Validación clínica</span>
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
                    <p class="aviso">Debe revisar todas las secciones antes de guardar</p>
                  }
                  @if (confirmError()) {
                    <p class="error">{{ confirmError() }}</p>
                  }
                  @if (confirmMsg()) {
                    <p class="ok">{{ confirmMsg() }}</p>
                  }
                  <div>
                    <button
                      (click)="confirmar()"
                      [disabled]="
                        !seccionesCompletas() ||
                        confirming() ||
                        historia()!.status === 'confirmada'
                      "
                    >
                      {{
                        confirming()
                          ? 'Guardando...'
                          : historia()!.status === 'confirmada'
                            ? '✅ Confirmada'
                            : '✅ Guardar y Confirmar'
                      }}
                    </button>
                    @if (historia()!.status === 'confirmada') {
                      <span class="badge estructurada">historia confirmada</span>
                    }
                  </div>
                </div>
              </section>
            } @else {
              <section class="card center">
                <p class="empty">Esta consulta aun no tiene historia clinica.</p>
                @if (consulta()?.transcription) {
                  <button (click)="generar()">🧠 Generar historia clínica</button>
                }
              </section>
            }
          }

          <!-- TAB 3: FHIR editable -->
          @if (tab() === 'fhir') {
            @if (loadingHistoria()) {
              <div class="card center"><div class="spinner"></div><p>Cargando...</p></div>
            } @else if (historia()) {
              <section class="card">
                <div class="barra">
                  <span class="etiqueta">Bundle FHIR R4 (editable)</span>
                  <div>
                    <button class="secundario" (click)="descargarJson()">⬇ Descargar .json</button>
                    <button class="secundario" (click)="restaurar()">Restaurar</button>
                    <button (click)="guardarFhir()" [disabled]="saving()">
                      {{ saving() ? 'Guardando...' : '💾 Guardar' }}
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
                  <summary>🕘 Historial de cambios</summary>
                  @if (auditLoading()) {
                    <p class="empty">Cargando...</p>
                  } @else if (auditEntries().length === 0) {
                    <p class="empty">Sin ediciones registradas aun.</p>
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
                <p class="empty">Genera primero la historia clinica para ver su JSON FHIR.</p>
              </section>
            }
          }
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
        gap: 1.25rem;
      }
      .card {
        background: #fff;
        border-radius: 12px;
        padding: 1.5rem 2rem;
        box-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
      }
      .cabecera {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 1rem;
      }
      .etiqueta {
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #1a5fb4;
      }
      .cabecera p {
        margin: 0.3rem 0 0;
      }
      .badge {
        font-size: 0.75rem;
        padding: 0.25rem 0.6rem;
        border-radius: 999px;
        background: #eee;
        color: #444;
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
      }
      .tabs {
        display: flex;
        gap: 0.5rem;
      }
      .tabs button {
        padding: 0.6rem 1.1rem;
        border: 1px solid #ccd;
        background: #fff;
        color: #334;
        border-radius: 8px 8px 0 0;
        cursor: pointer;
        font-size: 0.92rem;
      }
      .tabs button.active {
        background: #1a5fb4;
        border-color: #1a5fb4;
        color: #fff;
        font-weight: 600;
      }
      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 0.8rem;
      }
      .chip {
        font-size: 0.75rem;
        padding: 0.2rem 0.6rem;
        border-radius: 999px;
        background: #eee;
        color: #333;
      }
      .chip.fhir {
        background: #e3f2fd;
        color: #0d47a1;
        font-size: 0.8rem;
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
      .transcript {
        background: #f8f9fc;
        border: 1px solid #dde;
        border-radius: 8px;
        padding: 1rem;
        line-height: 1.8;
        white-space: pre-wrap;
        text-align: left;
      }
      .fhir-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 1rem;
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
      .barra {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 0.8rem;
        gap: 1rem;
        flex-wrap: wrap;
      }
      .barra div {
        display: flex;
        gap: 0.6rem;
      }
      .json {
        width: 100%;
        min-height: 420px;
        font-family: ui-monospace, 'Cascadia Code', monospace;
        font-size: 0.82rem;
        line-height: 1.5;
        padding: 0.9rem;
        border: 1px solid #ccd;
        border-radius: 8px;
        background: #0d1117;
        color: #c9d1d9;
        resize: vertical;
        tab-size: 2;
      }
      button {
        padding: 0.6rem 1.1rem;
        background: #1a5fb4;
        color: #fff;
        border: 0;
        border-radius: 8px;
        font-size: 0.95rem;
        cursor: pointer;
      }
      button:disabled {
        opacity: 0.6;
      }
      button.secundario {
        background: #667;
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
      .validacion {
        border-top: 1px solid #e3e6ef;
        margin-top: 1.25rem;
        padding-top: 1rem;
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
      }
      .checks {
        display: flex;
        gap: 1.5rem;
        flex-wrap: wrap;
      }
      .checks label {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        font-size: 0.9rem;
        cursor: pointer;
      }
      .aviso {
        color: #e65100;
        font-size: 0.9rem;
        margin: 0;
      }
      .historial {
        margin-top: 1.25rem;
        border-top: 1px solid #e3e6ef;
        padding-top: 0.75rem;
      }
      .historial summary {
        cursor: pointer;
        font-weight: 600;
        font-size: 0.9rem;
      }
      .audit-entrada {
        border-left: 3px solid #e3e6ef;
        padding: 0.25rem 0 0.25rem 0.75rem;
        margin: 0.75rem 0;
      }
      .audit-entrada ul {
        margin: 0.3rem 0 0;
        padding-left: 1.1rem;
        font-size: 0.85rem;
        color: #445;
      }
      .audit-entrada code {
        background: #f4f6fb;
        padding: 0 0.3rem;
        border-radius: 4px;
      }
      .ok {
        color: #2e7d32;
        font-size: 0.9rem;
      }
      .empty {
        color: #667;
        text-align: center;
        padding: 1.5rem 0;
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
  readonly saveMsg = signal<string | null>(null);
  readonly fhirError = signal<string | null>(null);
  readonly fhirText = signal('');
  readonly pdfLoading = signal(false);
  readonly pdfMsg = signal<string | null>(null);

  // HU21: secciones clinicas marcadas como revisadas (Anamnesis/Diagnostico/Tratamiento)
  readonly secciones = signal<Record<'anamnesis' | 'diagnostico' | 'tratamiento', boolean>>({
    anamnesis: false,
    diagnostico: false,
    tratamiento: false,
  });
  readonly confirming = signal(false);
  readonly confirmMsg = signal<string | null>(null);
  readonly confirmError = signal<string | null>(null);

  // HU13: historial de ediciones FHIR
  readonly auditEntries = signal<AuditEntry[]>([]);
  readonly auditLoading = signal(false);

  private fhirOriginal = '';

  readonly legend = computed(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const e of this.entities()) {
      const current = counts.get(e.label) ?? { name: e.label_name, count: 0 };
      current.count++;
      counts.set(e.label, current);
    }
    return [...counts.entries()].map(([label, v]) => ({ label, ...v }));
  });

  readonly highlightedHtml = computed(() => {
    const text = this.consulta()?.transcription ?? '';
    const ents = [...this.entities()].sort((a, b) => a.start - b.start);
    let html = '';
    let pos = 0;
    for (const e of ents) {
      if (e.start < pos || e.end > text.length) continue;
      html += this.escapar(text.slice(pos, e.start));
      html += `<span class="ent ent-${e.label.toLowerCase()}">${this.escapar(
        text.slice(e.start, e.end)
      )}</span>`;
      pos = e.end;
    }
    html += this.escapar(text.slice(pos));
    return html;
  });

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
    try {
      const h = await this.consultas.generateHistoria(this.consultaId);
      this.historia.set(h);
      this.syncSecciones(h);
      this.fhirOriginal = JSON.stringify(h.fhir, null, 2);
      this.fhirText.set(this.fhirOriginal);
      this.tab.set('historia');
      await this.load();
    } catch (err: any) {
      this.error.set(err?.error?.detail ?? 'Error al generar la historia');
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
      this.confirmMsg.set('Historia clínica confirmada y guardada');
    } catch (err: any) {
      this.confirmError.set(err?.error?.detail ?? 'No fue posible confirmar la historia');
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
      this.fhirError.set('No fue posible generar el archivo JSON: ' + e.message);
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
    try {
      await this.consultas.downloadPdf(this.consultaId);
      this.pdfMsg.set('PDF descargado correctamente.');
    } catch (err: any) {
      this.pdfMsg.set(
        'Error al generar el PDF: ' +
          (err?.error?.detail ?? err?.message ?? 'desconocido')
      );
    } finally {
      this.pdfLoading.set(false);
    }
  }

  /** Sube el PDF a Google Drive (responde 503 si no esta configurado). */
  async backupDrive(): Promise<void> {
    this.pdfLoading.set(true);
    this.pdfMsg.set(null);
    try {
      const res = await this.consultas.backupPdf(this.consultaId);
      const link = res.file?.['webViewLink'];
      this.pdfMsg.set(`✅ ${res.detail}${link ? ' — ' + link : ''}`);
    } catch (err: any) {
      const detail = err?.error?.detail;
      this.pdfMsg.set(
        '☁️ ' + (typeof detail === 'string' ? detail : 'No se pudo subir a Google Drive')
      );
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
      this.fhirError.set(err?.error?.detail ?? 'No se pudo guardar');
    } finally {
      this.saving.set(false);
    }
  }

  private escapar(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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
      this.error.set(err?.error?.detail ?? 'No se pudo cargar la consulta');
    } finally {
      this.loading.set(false);
    }
  }
}
