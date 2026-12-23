/**
 * Extraccion uniforme del mensaje de error de la API.
 *
 * El backend devuelve `{ detail: string }` en los HTTPException; si la
 * respuesta no tiene detail (red caida, 500 sin cuerpo, error de red)
 * se usa el texto por defecto de la pantalla.
 */
export function mensajeDeError(err: any, porDefecto: string): string {
  const detail = err?.error?.detail;
  if (typeof detail === 'string' && detail.trim() !== '') return detail;
  if (detail !== undefined && detail !== null && typeof detail !== 'string') {
    // FastAPI puede devolver detail como lista de validacion
    return Array.isArray(detail)
      ? detail.map((d) => d?.msg ?? String(d)).join('; ')
      : String(detail);
  }
  return porDefecto;
}
