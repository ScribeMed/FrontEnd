/** Texto de estado de consulta para la UI. */
export function estadoConsultaTexto(status: string | null | undefined): string {
  // HU18 esc.2: literal exacto del criterio de aceptacion de la tesis
  if (status === 'error_procesamiento') return 'Error en el procesamiento';
  return status ?? '';
}
