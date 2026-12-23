import { Entity } from '../core/consulta.service';

/**
 * Logica pura de resaltado de entidades NER en la transcripcion (HU07).
 *
 * Compartida por grabacion y consulta-detalle para que la leyenda y el
 * resaltado no se diverjan entre pantallas.
 */

export interface LeyendaItem {
  label: string;
  name: string;
  count: number;
}

/** Conteo de entidades por tipo para la leyenda. */
export function contarEntidades(entities: readonly Entity[]): LeyendaItem[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const e of entities) {
    const current = counts.get(e.label) ?? { name: e.label_name, count: 0 };
    current.count++;
    counts.set(e.label, current);
  }
  return [...counts.entries()].map(([label, v]) => ({ label, ...v }));
}

/** HU07: si alguna posicion es invalida o solapada, no hay resaltado fiable. */
export function resaltadoOk(text: string, entities: readonly Entity[]): boolean {
  const ents = [...entities].sort((a, b) => a.start - b.start);
  let pos = 0;
  for (const e of ents) {
    if (e.start < pos || e.end > text.length || e.end <= e.start) return false;
    pos = e.end;
  }
  return true;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Transcripcion con entidades resaltadas (HTML escapado).
 *
 * @param marcarBaja anade la clase `ent-baja` a las entidades con
 *   confianza 'baja' (senal HU22 de consulta-detalle).
 */
export function highlightedHtml(
  text: string,
  entities: readonly Entity[],
  marcarBaja = false
): string {
  // HU07: con posiciones invalidas se muestra texto plano (sin resaltar)
  if (!resaltadoOk(text, entities)) return escapeHtml(text);
  const ents = [...entities].sort((a, b) => a.start - b.start);
  let html = '';
  let pos = 0;
  for (const e of ents) {
    if (e.start < pos || e.end > text.length) continue; // solapados o invalidos
    const baja = marcarBaja && e.confianza === 'baja' ? ' ent-baja' : '';
    html += escapeHtml(text.slice(pos, e.start));
    html += `<span class="ent ent-${e.label.toLowerCase()}${baja}">${escapeHtml(
      text.slice(e.start, e.end)
    )}</span>`;
    pos = e.end;
  }
  html += escapeHtml(text.slice(pos));
  return html;
}
