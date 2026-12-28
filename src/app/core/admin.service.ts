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
  /** Tabla 10 de la tesis: completitud del registro (M1) y tasa de
   *  correccion medica (M2) sobre las historias del periodo. */
  calidad: {
    completitud_registro_pct: number | null;
    campos_obligatorios_evaluados: number;
    tasa_correccion_pct: number | null;
    campos_generados_ia: number;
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

/** Politica de purga (HU25) y respaldo (HU30) del sistema. */
export interface SystemConfig {
  purga_max_age_hours: number;
  backup_frecuencia_dias: number;
  backup_ultimo: {
    exito: boolean;
    detalle: string;
    archivo: string | null;
    creado_en: string | null;
  } | null;
}

/** Usuario del modulo de gestion (HU23). */
export interface Usuario {
  id: number;
  username: string;
  full_name: string;
  role: string;
  creado_en: string | null;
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

  /** HU24: auditoria de accesos (usuario/fecha/accion).
   *  Opcional: periodo desde/hasta (YYYY-MM-DD) filtrado en el servidor. */
  async accessLog(desde?: string, hasta?: string): Promise<AccessEntry[]> {
    const params: Record<string, string> = {};
    if (desde) params['desde'] = desde;
    if (hasta) params['hasta'] = hasta;
    return firstValueFrom(
      this.http.get<AccessEntry[]>(`${environment.apiUrl}/auth/access-log`, {
        headers: this.auth.authHeaders(),
        params,
      })
    );
  }

  /** HU25/HU30: politica de purga y frecuencia de respaldo vigente. */
  async config(): Promise<SystemConfig> {
    return firstValueFrom(
      this.http.get<SystemConfig>(`${environment.apiUrl}/admin/config`, {
        headers: this.auth.authHeaders(),
      })
    );
  }

  /** HU25/HU30: guarda la politica configurada por el administrador. */
  async updateConfig(cambios: {
    purga_max_age_hours?: number;
    backup_frecuencia_dias?: number;
  }): Promise<SystemConfig> {
    return firstValueFrom(
      this.http.put<SystemConfig>(`${environment.apiUrl}/admin/config`, cambios, {
        headers: this.auth.authHeaders(),
      })
    );
  }

  /** HU23: listado de usuarios del modulo de gestion (solo admin). */
  async usuarios(): Promise<Usuario[]> {
    return firstValueFrom(
      this.http.get<Usuario[]>(`${environment.apiUrl}/admin/usuarios`, {
        headers: this.auth.authHeaders(),
      })
    );
  }

  /** HU23: crea un usuario con rol valido (register con token de admin). */
  async crearUsuario(datos: {
    username: string;
    full_name: string;
    password: string;
    role: 'medico' | 'admin';
  }): Promise<void> {
    await firstValueFrom(
      this.http.post(`${environment.apiUrl}/auth/register`, datos, {
        headers: this.auth.authHeaders(),
      })
    );
  }
}
