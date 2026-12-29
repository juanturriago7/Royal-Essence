// Fragrance finder rules. It ships to the browser: keep it free of Zod and data.
import { comprable } from './bolsa';
import type { ProductoCliente } from './catalogoCliente';
import type { Variante } from './esquemas';
import { formatearPrecio } from './precios';

export interface Respuestas {
  familia: string | null; // null = no preference
  ocasion: string | null;
  tope: number | null;
}

export interface Recomendacion {
  producto: ProductoCliente;
  variante: Variante;
  motivo: string;
}

export const FAMILIAS: { valor: string; detalle: string }[] = [
  { valor: 'Acuática', detalle: 'Limpia, marina, ligera.' },
  { valor: 'Amaderada', detalle: 'Cedro, vetiver, oud.' },
  { valor: 'Ambarada', detalle: 'Cálida, envolvente, con ámbar.' },
  { valor: 'Aromática', detalle: 'Lavanda, menta, hierbas frescas.' },
  { valor: 'Cítrica', detalle: 'Fresca, luminosa, con energía.' },
  { valor: 'Floral', detalle: 'Flores blancas, rosa, iris.' },
  { valor: 'Frutal', detalle: 'Jugosa: frutos rojos, melón, mango.' },
  { valor: 'Gourmand', detalle: 'Dulce: miel, vainilla, tabaco.' },
];

export const OCASIONES: { valor: string; detalle: string }[] = [
  { valor: 'Diario', detalle: 'Para llevar todos los días.' },
  { valor: 'Noche', detalle: 'Con más presencia.' },
  { valor: 'Cita', detalle: 'Cercana y memorable.' },
  { valor: 'Evento especial', detalle: 'Para una ocasión señalada.' },
  { valor: 'Oficina', detalle: 'Discreta y pulida.' },
];

export const TOPES = [180000, 200000, 230000];

const minusculas = (texto: string) => texto.toLocaleLowerCase('es');

const PARA: Record<string, string> = {
  Diario: 'para el diario',
  Noche: 'para la noche',
  Cita: 'para una cita',
  'Evento especial': 'para un evento especial',
  Oficina: 'para la oficina',
};

function explicar(p: ProductoCliente, familia: string, r: Respuestas): string {
  const esFamilia = `es de la familia ${minusculas(familia)}`;
  const para = r.ocasion === null ? null : (PARA[r.ocasion] ?? `para ${minusculas(r.ocasion)}`);
  const sirve = r.ocasion !== null && p.ocasiones.includes(r.ocasion);
  if (sirve && r.familia !== null && r.familia !== familia) {
    return `Funciona ${para}, pero ${esFamilia}.`;
  }
  if (sirve && r.familia === null) return `Funciona ${para}.`;
  const inicio = `E${esFamilia.slice(1)}`;
  if (sirve) return `${inicio} y funciona ${para}.`;
  return para === null ? `${inicio}.` : `${inicio}, pero no está clasificado ${para}.`;
}

export function recomendar(
  ps: ProductoCliente[],
  r: Respuestas,
): { opciones: Recomendacion[]; sinClasificar: number } {
  const sinPreferencias = r.familia === null && r.ocasion === null;
  const candidatos = ps.flatMap((producto) => {
    const { familia } = producto;
    if (familia === null) return [];
    const variante = producto.variantes
      .filter(comprable)
      .filter((v) => r.tope === null || v.precio <= r.tope)
      .sort((a, b) => a.precio - b.precio)[0];
    if (!variante) return [];
    const puntos =
      (familia === r.familia ? 2 : 0) +
      (r.ocasion !== null && producto.ocasiones.includes(r.ocasion) ? 1 : 0);
    if (puntos === 0 && !sinPreferencias) return [];
    const motivo = `${explicar(producto, familia, r)} ${variante.ml} ml por ${formatearPrecio(variante.precio)}.`;
    return [{ producto, variante, motivo, puntos }];
  });
  // The sort is stable, so ties keep the catalog order.
  candidatos.sort(
    (a, b) => b.puntos - a.puntos || Number(b.producto.destacado) - Number(a.producto.destacado),
  );
  return {
    opciones: candidatos
      .slice(0, 3)
      .map(({ producto, variante, motivo }) => ({ producto, variante, motivo })),
    sinClasificar: ps.filter((p) => p.familia === null).length,
  };
}
