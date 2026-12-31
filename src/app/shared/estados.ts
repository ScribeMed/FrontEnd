/** Texto de estado de consulta/historia para la UI. */
export function estadoConsultaTexto(status: string | null | undefined): string {
  // HU18 esc.2: literal exacto del criterio de aceptacion de la tesis
  if (status === 'error_procesamiento') return 'Error en el procesamiento';
  const textos: Record<string, string> = {
    pendiente: 'Pendiente',
    transcrita: 'Transcrita',
    procesando: 'Procesando',
    estructurando: 'Estructurando',
    estructurada: 'Estructurada',
    borrador: 'Borrador',
    revision: 'En revisión',
    confirmada: 'Confirmada',
  };
  return textos[status ?? ''] ?? status ?? '';
}
