import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

/** Panel de metricas de IA para el admin (HU29). */
export interface Metricas {
  volumen: {
    consultas: number;
    historias: number;
    usuarios: number;
    pacientes: number;
    accesos: number;
  };
  entidades: {
    total: number;
    por_etiqueta: Record<string, number>;
    textos_analizados: number;
  };
  ediciones: {
    auditorias: number;
    campos_editados: number;
    historias_confirmadas: number;
  };
  tiempos: {
    transcripcion_promedio_s: number | null;
    transcripcion_muestras: number;
    generacion_promedio_s: number | null;
    generacion_muestras: number;
  };
}

/** Entrada de la auditoria de accesos (HU24): usuario/fecha/accion. */
export interface AccessEntry {
  id: number;
  username: string;
  accion: string;
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  /** HU29: metricas de IA (entidades, ediciones, tiempos).
   *  Opcional: periodo desde/hasta (YYYY-MM-DD) para el boton "Consultar". */
  async metricas(desde?: string, hasta?: string): Promise<Metricas> {
    const params: Record<string, string> = {};
    if (desde) params['desde'] = desde;
    if (hasta) params['hasta'] = hasta;
    return firstValueFrom(
      this.http.get<Metricas>(`${environment.apiUrl}/admin/metricas`, {
        headers: this.auth.authHeaders(),
        params,
      })
    );
  }

  /** HU24: auditoria de accesos (usuario/fecha/accion). */
  async accessLog(): Promise<AccessEntry[]> {
    return firstValueFrom(
      this.http.get<AccessEntry[]>(`${environment.apiUrl}/auth/access-log`, {
        headers: this.auth.authHeaders(),
      })
    );
  }
}
