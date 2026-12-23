import { z } from 'astro/zod';
import { describe, expect, it } from 'vitest';
import promocionesJson from '../../src/content/promociones.json';
import type { Linea } from '../../src/lib/bolsa';
import { esquemaPromocion, type Promocion } from '../../src/lib/esquemas';
import { fechaBogota, mejorDescuento, vigentes } from '../../src/lib/promociones';

const hoy = '2026-12-23';
const reales = z.array(esquemaPromocion).parse(promocionesJson);
// Test copies only: the source file stays unapproved.
const aprobada = (id: string, cambios: object = {}) =>
  ({ ...reales.find((p) => p.id === id)!, aprobada: true, ...cambios }) as Promocion;
const combo = aprobada('dia-noche');
const duo = aprobada('arma-duo');
const unidad = aprobada('seleccion');

const precios: Record<string, number> = {
  'RE-078': 185000,
  'RE-077': 184000,
  'RE-019': 170000,
  'RE-081': 230000,
  'RE-084': 300000,
  'RE-020': 170000,
};
const linea = (ref: string, cantidad = 1): Linea => ({
  sku: ref,
  ref,
  slug: ref.toLowerCase(),
  marca: 'Marca',
  nombre: ref,
  ml: 100,
  precio: precios[ref]!,
  cantidad,
  alt: ref,
  imagen: { src: `/${ref}.webp`, ancho: 400, alto: 500 },
});
const valor = (lineas: Linea[], promos: Promocion[]) =>
  mejorDescuento(lineas, promos, hoy)?.valor ?? null;

const pareja = (n = 1) => [linea('RE-078', n), linea('RE-077', n)];

describe('mejorDescuento', () => {
  it('gives nothing while the real promotions are unapproved', () => {
    const todo = Object.keys(precios).map((ref) => linea(ref, 2));
    expect(mejorDescuento(todo, reales, hoy)).toBeNull();
  });

  it('discounts a fixed combo down to its total', () => {
    expect(mejorDescuento(pareja(), [combo], hoy)).toEqual({
      id: 'dia-noche',
      titulo: 'Día y noche',
      valor: 30000,
    });
  });
  it('repeats the combo only up to limitePorBolsa', () => {
    expect(valor(pareja(2), [combo])).toBe(30000);
    expect(valor(pareja(2), [aprobada('dia-noche', { limitePorBolsa: 2 })])).toBe(60000);
    expect(valor(pareja(1), [aprobada('dia-noche', { limitePorBolsa: 2 })])).toBe(30000);
  });
  it('gives nothing for an incomplete combo or a total above the normal price', () => {
    expect(valor([linea('RE-078', 2)], [combo])).toBeNull();
    expect(valor(pareja(), [aprobada('dia-noche', { total: 400000 })])).toBeNull();
    expect(valor(pareja(), [aprobada('dia-noche', { total: 369000 })])).toBeNull();
  });

  it('discounts the cheaper perfume of the best group', () => {
    expect(valor([linea('RE-019'), linea('RE-084')], [duo])).toBe(25500);
    expect(valor([linea('RE-019'), linea('RE-081'), linea('RE-084')], [duo])).toBe(34500);
  });
  it('asks for different perfumes only when distintas', () => {
    expect(valor([linea('RE-084', 2)], [duo])).toBeNull();
    expect(valor([linea('RE-084', 2)], [aprobada('arma-duo', { distintas: false })])).toBe(45000);
  });
  it('groups from the highest price down, up to limitePorBolsa', () => {
    const lineas = [linea('RE-019', 2), linea('RE-081'), linea('RE-084', 2)];
    const con = (limitePorBolsa: number) =>
      valor(lineas, [aprobada('arma-duo', { distintas: false, limitePorBolsa })]);
    expect(con(1)).toBe(45000); // 300 + 300
    expect(con(2)).toBe(45000 + 25500); // then 230 + 170; the fifth unit is left alone
    expect(con(5)).toBe(45000 + 25500);
  });

  it('discounts single units up to limitePorBolsa', () => {
    expect(valor([linea('RE-020', 2)], [unidad])).toBe(17000);
    expect(valor([linea('RE-020', 2)], [aprobada('seleccion', { limitePorBolsa: 5 })])).toBe(34000);
    expect(valor([linea('RE-019')], [unidad])).toBeNull();
  });
  it('rounds to whole pesos', () => {
    const tercio = aprobada('seleccion', { porcentaje: 33.3333 });
    expect(valor([linea('RE-020')], [tercio])).toBe(56667);
  });

  it('applies only the larger promotion, the first one on a tie', () => {
    const lineas = [...pareja(), linea('RE-020')];
    expect(mejorDescuento(lineas, [unidad, combo], hoy)?.id).toBe('dia-noche');
    expect(mejorDescuento(lineas, [combo, unidad], hoy)?.id).toBe('dia-noche');
    const gemela = aprobada('seleccion', { id: 'gemela' });
    expect(mejorDescuento(lineas, [unidad, gemela], hoy)?.id).toBe('seleccion');
    expect(mejorDescuento(lineas, [gemela, unidad], hoy)?.id).toBe('gemela');
  });
  it('gives nothing for an empty bag', () => {
    expect(mejorDescuento([], [combo, duo, unidad], hoy)).toBeNull();
  });
});

describe('vigentes', () => {
  it.each([
    [{ desde: hoy }, 1],
    [{ hasta: hoy }, 1],
    [{ desde: '2026-12-24' }, 0], // today is the day before the start
    [{ hasta: '2026-12-22' }, 0], // today is the day after the end
    [{ desde: '2026-12-22', hasta: '2026-12-24' }, 1],
    [{ aprobada: false }, 0],
  ])('%j leaves %i active', (cambios, n) => {
    expect(vigentes([aprobada('seleccion', cambios)], hoy)).toHaveLength(n);
  });
  it('dates the day in Bogotá, not in UTC', () => {
    expect(fechaBogota(new Date('2026-12-24T03:00:00Z'))).toBe('2026-12-23');
    expect(fechaBogota(new Date('2026-12-24T05:00:00Z'))).toBe('2026-12-24');
  });
});
