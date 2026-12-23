import { persistentAtom } from '@nanostores/persistent';
import { atom } from 'nanostores';
import { conCantidad, decodificarBolsa, unidades, type Bolsa } from '../lib/bolsa';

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
  $bolsa.set(conCantidad(actual, sku, (actual[sku] ?? 0) + 1));
  if (unidades(actual) === 0) {
    $aviso.set(null);
    $bolsaAbierta.set(true);
  } else {
    $aviso.set({ sku, id: ++avisos });
  }
}

export function cambiarCantidad(sku: string, cantidad: number): void {
  $bolsa.set(conCantidad($bolsa.get(), sku, cantidad));
}

export function vaciar(): void {
  $bolsa.set({});
}
