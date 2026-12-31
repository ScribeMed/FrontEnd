import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { descargarBlob } from '../shared/descarga';

/** B9: timeouts nombrados de la API (ms) — sin numeros magicos. */
const TIMEOUT_GENERACION_MS = 300_000; // RAG + Qwen2.5 (puede recargar el modelo)
const TIMEOUT_BACKUP_MS = 120_000; // respaldo puntual a Google Drive

export interface Consulta {
  id: number;
  patient_id: number;
  medico_id: number;
  /** B2: nombre visible del medico (la cabecera no muestra el ID crudo). */
  medico_nombre?: string;
  status: string;
  transcription: string | null;
  consentimiento?: boolean;
  /** HU22: confianza ASR (promedio avg_logprob; negativo, cerca de 0 = mejor). */
  confianza_asr?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface Entity {
  text: string;
  label: string;
  label_name: string;
  start: number;
  end: number;
  /** HU22: origen de la entidad (alta = regla, baja = NER estadistico). */
  confianza?: string;
}

export interface EntitiesResponse {
  consulta_id: number;
  transcription: string;
  entities: Entity[];
  count: number;
}

/** Historia clinica estructurada (salida del LLM). */
export interface HistoriaClinica {
  motivo_consulta: string;
  sintomas: string[];
  antecedentes: string[];
  examen_fisico: string;
  diagnostico: string;
  tratamiento: string;
  seguimiento: string;
  alergias: string[];
  /** HU22: puntos dudosos de la transcripcion para revision manual. */
  dudas?: string[];
}

export interface HistoriaGenerada {
  historia_id: number;
  consulta_id: number;
  status: string;
  contenido: HistoriaClinica;
  fhir: Record<string, unknown>;
  fhir_summary: Record<string, number>;
  rag_context: { id: string; title: string; type: string; score: number }[];
  /** HU21: secciones clinicas marcadas como revisadas por el medico. */
  secciones_revisadas: Record<string, boolean>;
}

/** HU13: entrada del log de auditoria con el delta de una edicion FHIR. */
export interface AuditEntry {
  id: number;
  historia_id: number;
  user_id: number | null;
  username?: string | null;
  diff: Record<string, { antes: unknown; despues: unknown }>;
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class ConsultaService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private get headers() {
    return this.auth.authHeaders();
  }

  async createConsulta(
    patientId: number,
    consentimiento = false
  ): Promise<Consulta> {
    return firstValueFrom(
      this.http.post<Consulta>(
        `${environment.apiUrl}/consultas`,
        { patient_id: patientId, consentimiento },
        { headers: this.headers }
      )
    );
  }

  /** Lista las consultas recientes (ordenadas por id descendente). */
  async list(): Promise<Consulta[]> {
    return firstValueFrom(
      this.http.get<Consulta[]>(`${environment.apiUrl}/consultas`, {
        headers: this.headers,
      })
    );
  }

  /** Sube el audio y espera la transcripcion de Whisper. */
  async uploadAudio(consultaId: number, audio: Blob): Promise<Consulta> {
    const form = new FormData();
    form.append('file', audio, 'consulta.webm');

    return firstValueFrom(
      this.http.post<Consulta>(
        `${environment.apiUrl}/consultas/${consultaId}/audio`,
        form,
        { headers: this.headers }
      )
    );
  }

  async getConsulta(consultaId: number): Promise<Consulta> {
    return firstValueFrom(
      this.http.get<Consulta>(`${environment.apiUrl}/consultas/${consultaId}`, {
        headers: this.headers,
      })
    );
  }

  /** HU17: registra la aceptación del consentimiento informado (paso 2). */
  async updateConsulta(
    consultaId: number,
    cambios: { consentimiento?: boolean }
  ): Promise<Consulta> {
    return firstValueFrom(
      this.http.patch<Consulta>(
        `${environment.apiUrl}/consultas/${consultaId}`,
        cambios,
        { headers: this.headers }
      )
    );
  }

  /** R01 (tesis): el médico revisa y corrige la transcripción. */
  async updateTranscripcion(
    consultaId: number,
    transcription: string
  ): Promise<Consulta> {
    return firstValueFrom(
      this.http.patch<Consulta>(
        `${environment.apiUrl}/consultas/${consultaId}/transcripcion`,
        { transcription },
        { headers: this.headers }
      )
    );
  }

  /** Ejecuta el pipeline NER sobre la transcripcion. */
  async getEntities(consultaId: number): Promise<EntitiesResponse> {
    return firstValueFrom(
      this.http.get<EntitiesResponse>(
        `${environment.apiUrl}/consultas/${consultaId}/entidades`,
        { headers: this.headers }
      )
    );
  }

  /**
   * Genera la historia clinica con RAG + Qwen2.5 y la mapea a FHIR.
   * Puede tardar 1-3 minutos la primera vez (carga del modelo).
   */
  async generateHistoria(consultaId: number): Promise<HistoriaGenerada> {
    return firstValueFrom(
      this.http.post<HistoriaGenerada>(
        `${environment.apiUrl}/consultas/${consultaId}/historia`,
        {},
        { headers: this.headers, timeout: TIMEOUT_GENERACION_MS }
      )
    );
  }

  /** Recupera la historia clinica ya generada de una consulta. */
  async getHistoria(consultaId: number): Promise<HistoriaGenerada> {
    return firstValueFrom(
      this.http.get<HistoriaGenerada>(
        `${environment.apiUrl}/consultas/${consultaId}/historia`,
        { headers: this.headers }
      )
    );
  }

  /** Actualiza el JSON FHIR de una historia (edicion del medico). */
  async updateFhir(
    historiaId: number,
    fhir: Record<string, unknown>
  ): Promise<{ id: number; status: string }> {
    return firstValueFrom(
      this.http.put<{ id: number; status: string }>(
        `${environment.apiUrl}/historias/${historiaId}/fhir`,
        fhir,
        { headers: this.headers }
      )
    );
  }

  /** HU11: actualiza un campo de la vista de historia (edicion con "Aplicar"). */
  async updateContenido(
    historiaId: number,
    campos: Partial<HistoriaClinica>
  ): Promise<HistoriaGenerada> {
    return firstValueFrom(
      this.http.put<HistoriaGenerada>(
        `${environment.apiUrl}/historias/${historiaId}/contenido`,
        { campos },
        { headers: this.headers }
      )
    );
  }

  /** HU20+HU21: guardado definitivo (secciones revisadas + campos obligatorios). */
  async confirmarHistoria(
    historiaId: number,
    secciones: Record<string, boolean>
  ): Promise<{
    id: number;
    status: string;
    secciones_revisadas: Record<string, boolean>;
  }> {
    return firstValueFrom(
      this.http.post<{
        id: number;
        status: string;
        secciones_revisadas: Record<string, boolean>;
      }>(
        `${environment.apiUrl}/historias/${historiaId}/confirmar`,
        { secciones },
        { headers: this.headers }
      )
    );
  }

  /** HU13: historial de ediciones FHIR de la historia (mas reciente primero). */
  async getAudit(historiaId: number): Promise<AuditEntry[]> {
    return firstValueFrom(
      this.http.get<AuditEntry[]>(
        `${environment.apiUrl}/historias/${historiaId}/audit`,
        { headers: this.headers }
      )
    );
  }

  /** Descarga el PDF de la historia clinica y lo guarda en el equipo. */
  async downloadPdf(consultaId: number): Promise<void> {
    const blob = await firstValueFrom(
      this.http.get(`${environment.apiUrl}/consultas/${consultaId}/pdf`, {
        headers: this.headers,
        responseType: 'blob',
      })
    );

    // Extrae el nombre sugerido por el backend si existe
    descargarBlob(blob, `historia_consulta_${consultaId}.pdf`);
  }

  /** Sube el PDF a Google Drive. Devuelve 503 si no esta configurado. */
  async backupPdf(
    consultaId: number
  ): Promise<{ ok: boolean; detail: string; file: Record<string, string> | null }> {
    return firstValueFrom(
      this.http.post<{ ok: boolean; detail: string; file: Record<string, string> | null }>(
        `${environment.apiUrl}/consultas/${consultaId}/backup`,
        {},
        { headers: this.headers, timeout: TIMEOUT_BACKUP_MS }
      )
    );
  }
}
