import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AudioService, RecordingState } from '../../core/audio.service';
import { ConsultaService } from '../../core/consulta.service';

type Step = 'paciente' | 'grabacion' | 'procesando' | 'resultado';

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
              <button type="submit" [disabled]="patientForm.invalid || busy()">
                Iniciar grabación
              </button>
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
            <h2>3. Transcripción</h2>
            @if (transcription()) {
              <p class="transcript">{{ transcription() }}</p>
            } @else {
              <p class="error">No se obtuvo transcripcion.</p>
            }
            <div class="controls">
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
        line-height: 1.6;
        white-space: pre-wrap;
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
  private readonly router = inject(Router);

  readonly audio = inject(AudioService);

  readonly step = signal<Step>('paciente');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly transcription = signal<string | null>(null);

  private consultaId: number | null = null;

  readonly patientForm = this.fb.nonNullable.group({
    first_name: ['', Validators.required],
    last_name: ['', Validators.required],
    dni: ['', [Validators.required, Validators.minLength(8)]],
    birth_date: ['', Validators.required],
    sex: ['F', Validators.required],
  });

  async startRecording(): Promise<void> {
    if (this.patientForm.invalid) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const data = this.patientForm.getRawValue();
      const patient = await this.consultas.createPatient({
        ...data,
        sex: data.sex as 'M' | 'F',
      });
      const consulta = await this.consultas.createConsulta(patient.id);
      this.consultaId = consulta.id;
      await this.audio.start();
      this.step.set('grabacion');
    } catch (err: any) {
      this.error.set(err?.error?.detail ?? 'No se pudo iniciar la consulta');
    } finally {
      this.busy.set(false);
    }
  }

  async finishRecording(): Promise<void> {
    const audioBlob = await this.audio.stop();
    if (!this.consultaId) return;

    this.step.set('procesando');
    this.error.set(null);
    try {
      const consulta = await this.consultas.uploadAudio(this.consultaId, audioBlob);
      this.transcription.set(consulta.transcription);
      this.step.set('resultado');
    } catch (err: any) {
      this.error.set(err?.error?.detail ?? 'Error al transcribir el audio');
      this.step.set('resultado');
    }
  }

  reset(): void {
    this.audio.reset();
    this.transcription.set(null);
    this.consultaId = null;
    this.patientForm.reset({ first_name: '', last_name: '', dni: '', birth_date: '', sex: 'F' });
    this.step.set('paciente');
  }

  goBack(): void {
    this.audio.reset();
    this.router.navigate(['/dashboard']);
  }
}
