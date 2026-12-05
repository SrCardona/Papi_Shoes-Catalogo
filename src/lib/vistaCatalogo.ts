import type { FilterState } from '../types';

/**
 * Cómo quedó una vista del catálogo cuando el visitante se fue a una ficha:
 * los filtros, cuántas tarjetas había montadas y dónde iba el scroll.
 *
 * Se guarda por entrada del historial (`location.key`), así que "atrás"
 * devuelve justo esa vista y no la de otra pestaña o la de otro filtro. Vive en
 * `sessionStorage`: muere con la pestaña, que es lo que dura un "atrás".
 */
export interface VistaCatalogo {
  filtros: FilterState;
  visibles: number;
  scrollY: number;
}

const PREFIJO = 'papi_vista_catalogo:';

/* Si la aplicación ya cambió de ruta en esta carga. Una carga nueva de la
   página también llega como "POP" —y la primera entrada del historial siempre
   tiene la misma clave—, así que sin esto entrar de cero a /sneakers
   restauraba la vista de una visita anterior en la misma pestaña. */
let yaNavego = false;

export function marcarNavegacion() {
  yaNavego = true;
}

export function vieneDeNavegar() {
  return yaNavego;
}

export function leerVista(clave: string): VistaCatalogo | null {
  try {
    const crudo = sessionStorage.getItem(PREFIJO + clave);
    if (!crudo) return null;
    const v = JSON.parse(crudo) as VistaCatalogo;
    if (!v || typeof v.scrollY !== 'number' || typeof v.visibles !== 'number' || !v.filtros) {
      return null;
    }
    return v;
  } catch {
    return null;
  }
}

export function guardarVista(clave: string, vista: VistaCatalogo) {
  try {
    sessionStorage.setItem(PREFIJO + clave, JSON.stringify(vista));
  } catch {
    // Sin almacenamiento (navegación privada): "atrás" vuelve al inicio, como antes.
  }
}
