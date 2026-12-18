import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface PatientCreate {
  first_name: string;
  last_name: string;
  dni: string;
  birth_date: string;
  sex: 'M' | 'F';
}

export interface Patient extends PatientCreate {
  id: number;
}

export interface Consulta {
  id: number;
  patient_id: number;
  medico_id: number;
  status: string;
  transcription: string | null;
}

export interface Entity {
  text: string;
  label: string;
  label_name: string;
  start: number;
  end: number;
}

export interface EntitiesResponse {
  consulta_id: number;
  transcription: string;
  entities: Entity[];
  count: number;
}

@Injectable({ providedIn: 'root' })
export class ConsultaService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private get headers() {
    return this.auth.authHeaders();
  }

  async createPatient(data: PatientCreate): Promise<Patient> {
    return firstValueFrom(
      this.http.post<Patient>(`${environment.apiUrl}/pacientes`, data, {
        headers: this.headers,
      })
    );
  }

  async createConsulta(patientId: number): Promise<Consulta> {
    return firstValueFrom(
      this.http.post<Consulta>(
        `${environment.apiUrl}/consultas`,
        { patient_id: patientId },
        { headers: this.headers }
      )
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

  /** Ejecuta el pipeline NER sobre la transcripcion. */
  async getEntities(consultaId: number): Promise<EntitiesResponse> {
    return firstValueFrom(
      this.http.get<EntitiesResponse>(
        `${environment.apiUrl}/consultas/${consultaId}/entidades`,
        { headers: this.headers }
      )
    );
  }
}
