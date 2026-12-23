import { persistentAtom } from '@nanostores/persistent';
import { atom } from 'nanostores';
import { conCantidad, decodificarBolsa, resolverBolsa, unidades, type Bolsa } from '../lib/bolsa';
import { articulo, medicionActiva, medir } from '../lib/medicion';
import { $catalogo, cargarCatalogo } from './catalogo';

export const $bolsa = persistentAtom<Bolsa>(
  're:bolsa',
  {},
  { encode: JSON.stringify, decode: decodificarBolsa },
);
export const $bolsaAbierta = atom(false);
export const $aviso = atom<{ sku: string; id: number } | null>(null);

let avisos = 0;

// The first item opens the bag; later ones only announce themselves.
export function agregar(sku: string): void {
  const actual = $bolsa.get();
  cambiarCantidad(sku, (actual[sku] ?? 0) + 1);
  if (unidades(actual) === 0) {
    $aviso.set(null);
    $bolsaAbierta.set(true);
  } else {
    $aviso.set({ sku, id: ++avisos });
  }
}

export function cambiarCantidad(sku: string, cantidad: number): void {
  const actual = $bolsa.get();
  const nueva = conCantidad(actual, sku, cantidad);
  $bolsa.set(nueva);
  const sumadas = (nueva[sku] ?? 0) - (actual[sku] ?? 0);
  if (sumadas > 0 && medicionActiva()) void medirAgregado(sku, sumadas);
}

async function medirAgregado(sku: string, cantidad: number) {
  try {
    await cargarCatalogo();
    const catalogo = $catalogo.get();
    if (catalogo.estado !== 'listo') return;
    const { lineas } = resolverBolsa({ [sku]: cantidad }, catalogo.datos.productos);
    if (lineas.length > 0) medir('add_to_cart', lineas.map(articulo));
  } catch {
    // Measurement never affects the bag.
  }
}

export function vaciar(): void {
  $bolsa.set({});
}
