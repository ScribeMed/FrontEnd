/** HU27 (B10): registros pendientes de sincronizacion en localStorage.
 *  Unica fuente de la clave `scribemed_pendiente_*` (antes duplicada en
 *  dashboard y consulta-detalle).
 */

export interface PendienteLocal {
  historia_id: number;
  consulta_id: number;
  secciones_revisadas: Record<string, boolean>;
  guardado_en: string;
}

const PREFIJO = 'scribemed_pendiente_';

/** Clave del pendiente para una historia. */
export function clavePendiente(historiaId: number): string {
  return `${PREFIJO}${historiaId}`;
}

/** Indica si una clave de localStorage es un pendiente. */
export function esClavePendiente(key: string | null): key is string {
  return !!key && key.startsWith(PREFIJO);
}

/** Lee todos los pendientes locales (vacio si localStorage esta bloqueado). */
export function leerPendientes(): PendienteLocal[] {
  const items: PendienteLocal[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!esClavePendiente(key)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      items.push(JSON.parse(raw));
    }
  } catch {
    // localStorage inaccesible: no bloquea la UI
  }
  return items;
}

/** Guarda un pendiente; devuelve false si localStorage esta lleno/bloqueado. */
export function guardarPendiente(p: PendienteLocal): boolean {
  try {
    localStorage.setItem(clavePendiente(p.historia_id), JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

/** Elimina el pendiente de una historia. */
export function eliminarPendiente(historiaId: number): void {
  localStorage.removeItem(clavePendiente(historiaId));
}
