import type { Variante } from './esquemas';

const cop = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

export function formatearPrecio(valor: number): string {
  return cop.format(valor).replace(/\s/g, '');
}

export function textoPrecio(variantes: Variante[]): string {
  const precios = variantes.flatMap((v) => (v.precio === null ? [] : [v.precio]));
  if (precios.length === 0) return 'Precio por confirmar';
  const menor = Math.min(...precios);
  // "Desde" also covers a priced variant next to an unpriced one.
  const unico = precios.length === variantes.length && precios.every((p) => p === menor);
  return unico ? formatearPrecio(menor) : `Desde ${formatearPrecio(menor)}`;
}
