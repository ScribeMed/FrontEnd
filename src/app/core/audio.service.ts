import { Injectable, signal } from '@angular/core';

export type RecordingState = 'idle' | 'recording' | 'paused' | 'processing';

@Injectable({ providedIn: 'root' })
export class AudioService {
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private timerInterval: ReturnType<typeof setInterval> | null = null;

  readonly state = signal<RecordingState>('idle');
  readonly elapsedSeconds = signal(0);

  /** Inicia la grabacion del microfono. */
  async start(): Promise<void> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = [];
    this.mediaRecorder = new MediaRecorder(stream);

    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };
    this.mediaRecorder.start();
    this.state.set('recording');
    this.startTimer();
  }

  pause(): void {
    if (this.mediaRecorder?.state === 'recording') {
      this.mediaRecorder.pause();
      this.state.set('paused');
      this.stopTimer();
    }
  }

  resume(): void {
    if (this.mediaRecorder?.state === 'paused') {
      this.mediaRecorder.resume();
      this.state.set('recording');
      this.startTimer();
    }
  }

  /** Detiene la grabacion y devuelve el audio completo. */
  stop(): Promise<Blob> {
    return new Promise((resolve) => {
      const recorder = this.mediaRecorder;
      if (!recorder || recorder.state === 'inactive') {
        resolve(new Blob(this.chunks, { type: 'audio/webm' }));
        return;
      }
      recorder.onstop = () => {
        // Libera el microfono
        recorder.stream.getTracks().forEach((track) => track.stop());
        this.state.set('idle');
        this.stopTimer();
        resolve(new Blob(this.chunks, { type: recorder.mimeType || 'audio/webm' }));
      };
      recorder.stop();
    });
  }

  reset(): void {
    // Libera el microfono si la grabacion quedo activa: reset() se llama
    // al salir de la pantalla (volver, cancelar, navegar desde el sidebar);
    // sin esto los tracks seguian capturando en segundo plano.
    const recorder = this.mediaRecorder;
    if (recorder) {
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // el recorder ya se detuvo entre medias
        }
      }
      recorder.stream.getTracks().forEach((track) => track.stop());
      this.mediaRecorder = null;
    }
    this.chunks = [];
    this.elapsedSeconds.set(0);
    this.state.set('idle');
    this.stopTimer();
  }

  get formattedTime(): string {
    const total = this.elapsedSeconds();
    const min = Math.floor(total / 60)
      .toString()
      .padStart(2, '0');
    const sec = (total % 60).toString().padStart(2, '0');
    return `${min}:${sec}`;
  }

  private startTimer(): void {
    this.stopTimer();
    this.timerInterval = setInterval(() => {
      this.elapsedSeconds.update((v) => v + 1);
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }
}
