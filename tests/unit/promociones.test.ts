import { z } from 'astro/zod';
import { describe, expect, it } from 'vitest';
import type { Linea } from '../../src/lib/bolsa';
import { esquemaPromocion, type Promocion } from '../../src/lib/esquemas';
import { beneficio, fechaBogota, mejorDescuento, vigentes } from '../../src/lib/promociones';

const hoy = '2026-12-23';
// The rules are tested on fixed promotions, so the client can edit the real file freely.
const base = {
  muestra: false,
  aprobada: true,
  texto: 'Texto.',
  accion: 'Ver',
  desde: null,
  hasta: null,
  cupos: null,
  limitePorBolsa: 1,
  condiciones: null,
};
const refs = (...lista: string[]) => lista.map((ref) => ({ ref, perfume: ref }));
const fijas = z.array(esquemaPromocion).parse([
  {
    ...base,
    id: 'dia-noche',
    titulo: 'Día y noche',
    referencias: refs('RE-078', 'RE-077'),
    tipo: 'comboFijo',
    total: 339000,
  },
  {
    ...base,
    id: 'arma-duo',
    titulo: 'Arma tu dúo',
    referencias: refs('RE-019', 'RE-081', 'RE-084'),
    tipo: 'porcentajeMenor',
    cantidad: 2,
    distintas: true,
    porcentaje: 15,
  },
  {
    ...base,
    id: 'seleccion',
    titulo: 'Selección de la casa',
    referencias: refs('RE-020'),
    tipo: 'porcentajeUnidad',
    porcentaje: 10,
  },
]);
const aprobada = (id: string, cambios: object = {}) =>
  ({ ...fijas.find((p) => p.id === id)!, ...cambios }) as Promocion;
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
  it('gives nothing while the promotions are unapproved', () => {
    const todo = Object.keys(precios).map((ref) => linea(ref, 2));
    const sinAprobar = fijas.map((p) => ({ ...p, aprobada: false }));
    expect(mejorDescuento(todo, sinAprobar, hoy)).toBeNull();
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

describe('beneficio', () => {
  it('states the offer from the data, with its limit', () => {
    expect(beneficio(combo)).toBe('El conjunto por $339.000. Máximo 1 por pedido.');
    expect(beneficio(unidad)).toBe('10 % de descuento. Máximo 1 unidad por pedido.');
    expect(beneficio(aprobada('seleccion', { porcentaje: 12.5, limitePorBolsa: 3 }))).toBe(
      '12,5 % de descuento. Máximo 3 unidades por pedido.',
    );
    expect(beneficio(duo)).toBe(
      '15 % de descuento en el de menor precio de cada 2 perfumes distintos. Máximo 1 vez por pedido.',
    );
    expect(beneficio(aprobada('arma-duo', { distintas: false, limitePorBolsa: 2 }))).toBe(
      '15 % de descuento en el de menor precio de cada 2 perfumes. Máximo 2 veces por pedido.',
    );
  });
});
