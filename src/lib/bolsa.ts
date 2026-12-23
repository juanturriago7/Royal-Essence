import type { ProductoCliente } from './catalogoCliente';
import type { Variante } from './esquemas';

export type Bolsa = Record<string, number>; // sku -> quantity
export const MAXIMO_POR_SKU = 99;

export interface Linea {
  sku: string;
  ref: string;
  slug: string;
  marca: string;
  nombre: string;
  ml: number;
  precio: number;
  cantidad: number;
  alt: string;
  imagen: ProductoCliente['imagen'];
}

export function comprable(v: Variante): v is Variante & { precio: number } {
  return v.precio !== null && v.disponible !== false;
}

// The text comes from storage, so nothing in it is trusted.
export function decodificarBolsa(texto: string): Bolsa {
  let valor: unknown;
  try {
    valor = JSON.parse(texto);
  } catch {
    return {};
  }
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return {};
  return Object.fromEntries(
    Object.entries(valor).filter(
      (par): par is [string, number] =>
        Number.isInteger(par[1]) && par[1] >= 1 && par[1] <= MAXIMO_POR_SKU,
    ),
  );
}

export function conCantidad(b: Bolsa, sku: string, cantidad: number): Bolsa {
  const n = Math.min(Math.trunc(cantidad), MAXIMO_POR_SKU);
  if (n >= 1) return { ...b, [sku]: n };
  return Object.fromEntries(Object.entries(b).filter(([otro]) => otro !== sku));
}

export function unidades(b: Bolsa): number {
  return Object.values(b).reduce((total, n) => total + n, 0);
}

export function resolverBolsa(
  b: Bolsa,
  ps: ProductoCliente[],
): { lineas: Linea[]; descartados: string[] } {
  const porSku = new Map(ps.flatMap((p) => p.variantes.map((v) => [v.sku, { p, v }] as const)));
  const lineas: Linea[] = [];
  const descartados: string[] = [];
  for (const [sku, cantidad] of Object.entries(b)) {
    const hallado = porSku.get(sku);
    if (!hallado || !comprable(hallado.v)) {
      descartados.push(sku);
      continue;
    }
    const { slug, marca, nombre, alt, imagen } = hallado.p;
    const { ref, ml, precio } = hallado.v;
    lineas.push({ sku, ref, slug, marca, nombre, ml, precio, cantidad, alt, imagen });
  }
  return { lineas, descartados };
}

export function subtotal(lineas: Linea[]): number {
  return lineas.reduce((total, l) => total + l.precio * l.cantidad, 0);
}
