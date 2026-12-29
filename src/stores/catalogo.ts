import { atom, type ReadableAtom } from 'nanostores';
import type { CatalogoCliente } from '../lib/catalogoCliente';

export type EstadoCatalogo =
  { estado: 'inactivo' | 'cargando' | 'error' } | { estado: 'listo'; datos: CatalogoCliente };

const estado = atom<EstadoCatalogo>({ estado: 'inactivo' });
export const $catalogo: ReadableAtom<EstadoCatalogo> = estado;

let enCurso: Promise<void> | null = null;

export function cargarCatalogo(): Promise<void> {
  if (estado.get().estado === 'listo') return Promise.resolve();
  enCurso ??= pedir().finally(() => (enCurso = null));
  return enCurso;
}

async function pedir() {
  estado.set({ estado: 'cargando' });
  try {
    // Without a limit a stalled request would leave the bag loading for good.
    // Safari before 16 has no AbortSignal.timeout: there the request simply has no limit.
    const respuesta = await fetch('/datos/catalogo.json', {
      signal: AbortSignal.timeout?.(10_000) ?? null,
    });
    if (!respuesta.ok) throw new Error(`catalogo.json: ${respuesta.status}`);
    const datos = (await respuesta.json()) as CatalogoCliente;
    if (!Array.isArray(datos.productos) || !Array.isArray(datos.promociones)) {
      throw new Error('catalogo.json: formato inesperado');
    }
    estado.set({ estado: 'listo', datos });
  } catch {
    estado.set({ estado: 'error' });
  }
}
