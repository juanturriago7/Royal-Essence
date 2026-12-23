import type { Linea } from './bolsa';
import type { Promocion } from './esquemas';

export interface Descuento {
  id: string;
  titulo: string;
  valor: number;
}

type Tipo<T extends Promocion['tipo']> = Extract<Promocion, { tipo: T }>;

const formatoBogota = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function fechaBogota(d: Date): string {
  // Built from parts: the order and separators of a locale's format are not guaranteed.
  const partes = new Map(formatoBogota.formatToParts(d).map((p) => [p.type, p.value]));
  return `${partes.get('year')}-${partes.get('month')}-${partes.get('day')}`;
}

// ISO dates compare correctly as text; both ends are inclusive.
export function vigentes(ps: Promocion[], hoy: string): Promocion[] {
  return ps.filter(
    (p) =>
      p.aprobada && (p.desde === null || p.desde <= hoy) && (p.hasta === null || hoy <= p.hasta),
  );
}

export function mejorDescuento(lineas: Linea[], ps: Promocion[], hoy: string): Descuento | null {
  let mejor: Descuento | null = null;
  for (const p of vigentes(ps, hoy)) {
    const valor = descuentoDe(p, lineas);
    if (valor > (mejor?.valor ?? 0)) mejor = { id: p.id, titulo: p.titulo, valor };
  }
  return mejor;
}

function descuentoDe(p: Promocion, lineas: Linea[]): number {
  const citadas = new Set(p.referencias.map((r) => r.ref));
  const elegibles = lineas.filter((l) => citadas.has(l.ref));
  switch (p.tipo) {
    case 'comboFijo':
      return comboFijo(p, elegibles);
    case 'porcentajeMenor':
      return porcentajeMenor(p, porPrecio(elegibles));
    case 'porcentajeUnidad':
      return porPrecio(elegibles)
        .slice(0, p.limitePorBolsa)
        .reduce((total, l) => total + parte(l.precio, p.porcentaje), 0);
  }
}

function comboFijo(p: Tipo<'comboFijo'>, elegibles: Linea[]): number {
  const pedidas = new Map<string, number>();
  for (const { ref } of p.referencias) pedidas.set(ref, (pedidas.get(ref) ?? 0) + 1);
  let veces = p.limitePorBolsa;
  let normal = 0;
  for (const [ref, n] of pedidas) {
    const linea = elegibles.find((l) => l.ref === ref);
    if (!linea) return 0;
    veces = Math.min(veces, Math.floor(linea.cantidad / n));
    normal += linea.precio * n;
  }
  return Math.max(0, Math.round(normal - p.total)) * veces;
}

// One entry per unit, most expensive first.
function porPrecio(lineas: Linea[]): Linea[] {
  return lineas
    .flatMap((l) => Array<Linea>(l.cantidad).fill(l))
    .sort((a, b) => b.precio - a.precio);
}

function porcentajeMenor(p: Tipo<'porcentajeMenor'>, orden: Linea[]): number {
  // With "distintas" each perfume counts once; the schema then limits it to one group.
  const unidades = p.distintas
    ? orden.filter((l, i) => orden.findIndex((o) => o.slug === l.slug) === i)
    : orden;
  const grupos = Math.min(Math.floor(unidades.length / p.cantidad), p.limitePorBolsa);
  let total = 0;
  for (let g = 1; g <= grupos; g++) {
    total += parte(unidades[g * p.cantidad - 1]!.precio, p.porcentaje);
  }
  return total;
}

function parte(precio: number, porcentaje: number): number {
  return Math.round((precio * porcentaje) / 100);
}
