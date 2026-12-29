import { describe, expect, it } from 'vitest';
import {
  comprable,
  conCantidad,
  decodificarBolsa,
  resolverBolsa,
  subtotal,
  unidades,
  type Linea,
} from '../../src/lib/bolsa';
import type { ProductoCliente } from '../../src/lib/catalogoCliente';
import type { Variante } from '../../src/lib/esquemas';

const variante = (sku: string, cambios: Partial<Variante> = {}): Variante => ({
  sku,
  ref: `RE-${sku}`,
  ml: 100,
  precio: 170000,
  disponible: true,
  ...cambios,
});

const producto = (slug: string, variantes: Variante[]): ProductoCliente => ({
  slug,
  marca: 'Lattafa',
  nombre: slug,
  concentracion: 'Eau de Parfum',
  familia: null,
  ocasiones: [],
  destacado: false,
  alt: `Lattafa ${slug}, 100 ml`,
  imagen: { src: `/${slug}.webp`, ancho: 400, alto: 500 },
  variantes,
});

const catalogo = [
  producto('uno', [variante('A'), variante('B', { precio: 300000, ml: 50 })]),
  producto('dos', [variante('SIN', { precio: null }), variante('NO', { disponible: false })]),
  producto('tres', [variante('DUDA', { disponible: null })]),
];

describe('comprable', () => {
  it('needs a price and not being sold out', () => {
    expect(comprable(variante('A'))).toBe(true);
    expect(comprable(variante('A', { disponible: null }))).toBe(true);
    expect(comprable(variante('A', { precio: null }))).toBe(false);
    expect(comprable(variante('A', { disponible: false }))).toBe(false);
  });
});

describe('decodificarBolsa', () => {
  it.each(['', 'no json', 'null', '[1]', '5', '"A"'])('returns an empty bag for %j', (texto) => {
    expect(decodificarBolsa(texto)).toEqual({});
  });
  it('keeps only whole quantities from 1 to 99', () => {
    const texto = JSON.stringify({ a: 0, b: -1, c: 1.5, d: '2', e: 100, f: null, g: 1, h: 99 });
    expect(decodificarBolsa(texto)).toEqual({ g: 1, h: 99 });
  });
});

describe('conCantidad', () => {
  it('sets, removes and caps without changing the original bag', () => {
    const bolsa = { A: 1 };
    expect(conCantidad(bolsa, 'B', 2)).toEqual({ A: 1, B: 2 });
    expect(conCantidad(bolsa, 'A', 0)).toEqual({});
    expect(conCantidad(bolsa, 'A', -3)).toEqual({});
    expect(conCantidad(bolsa, 'A', Number.NaN)).toEqual({});
    expect(conCantidad(bolsa, 'A', 100)).toEqual({ A: 99 });
    expect(conCantidad(bolsa, 'A', 2.7)).toEqual({ A: 2 });
    expect(bolsa).toEqual({ A: 1 });
  });
  it('counts units', () => {
    expect(unidades({})).toBe(0);
    expect(unidades({ A: 2, B: 3 })).toBe(5);
  });
});

describe('resolverBolsa', () => {
  it('drops unknown, unpriced and sold out SKUs', () => {
    const r = resolverBolsa({ A: 2, NADA: 1, SIN: 1, NO: 1, DUDA: 1 }, catalogo);
    expect(r.lineas.map((l) => l.sku)).toEqual(['A', 'DUDA']);
    expect(r.descartados).toEqual(['NADA', 'SIN', 'NO']);
  });
  it('takes every detail from the catalog', () => {
    expect(resolverBolsa({ B: 2 }, catalogo).lineas).toEqual([
      {
        sku: 'B',
        ref: 'RE-B',
        slug: 'uno',
        marca: 'Lattafa',
        nombre: 'uno',
        ml: 50,
        precio: 300000,
        cantidad: 2,
        alt: 'Lattafa uno, 100 ml',
        imagen: { src: '/uno.webp', ancho: 400, alto: 500 },
      },
    ]);
  });
});

describe('subtotal', () => {
  it('adds price times quantity', () => {
    const lineas = [
      { precio: 170000, cantidad: 2 },
      { precio: 300000, cantidad: 1 },
    ] as Linea[];
    expect(subtotal(lineas)).toBe(640000);
    expect(subtotal([])).toBe(0);
  });
});
