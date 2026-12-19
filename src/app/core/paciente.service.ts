import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface Patient {
  id: number;
  first_name: string;
  last_name: string;
  dni: string;
  birth_date: string;
  sex: 'M' | 'F';
}

/** Consulta del historial de un paciente (incluye historia si existe). */
export interface PatientConsulta {
  id: number;
  patient_id: number;
  medico_id: number;
  status: string;
  transcription: string | null;
  created_at: string;
  updated_at: string;
  historia_id: number | null;
}

@Injectable({ providedIn: 'root' })
export class PacienteService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private get headers() {
    return this.auth.authHeaders();
  }

  async list(): Promise<Patient[]> {
    return firstValueFrom(
      this.http.get<Patient[]>(`${environment.apiUrl}/pacientes`, {
        headers: this.headers,
      })
    );
  }

  async get(patientId: number): Promise<Patient> {
    return firstValueFrom(
      this.http.get<Patient>(`${environment.apiUrl}/pacientes/${patientId}`, {
        headers: this.headers,
      })
    );
  }

  async consultas(patientId: number): Promise<PatientConsulta[]> {
    return firstValueFrom(
      this.http.get<PatientConsulta[]>(
        `${environment.apiUrl}/pacientes/${patientId}/consultas`,
        { headers: this.headers }
      )
    );
  }
}
