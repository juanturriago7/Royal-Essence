import { describe, expect, it } from 'vitest';
import productosJson from '../../src/content/productos.json';
import type { ProductoCliente } from '../../src/lib/catalogoCliente';
import type { Variante } from '../../src/lib/esquemas';
import {
  FAMILIAS,
  OCASIONES,
  recomendar,
  TOPES,
  type Respuestas,
} from '../../src/lib/recomendador';

const v = (cambios: Partial<Variante> = {}): Variante => ({
  sku: 'X-100',
  ref: 'RE-900',
  ml: 100,
  precio: 170000,
  disponible: true,
  ...cambios,
});
const p = (slug: string, cambios: Partial<ProductoCliente> = {}): ProductoCliente => ({
  slug,
  marca: 'Casa',
  nombre: slug,
  concentracion: 'Eau de Parfum',
  familia: 'Gourmand',
  ocasiones: ['Noche'],
  destacado: false,
  alt: slug,
  imagen: { src: '', ancho: 1, alto: 1 },
  variantes: [v()],
  ...cambios,
});
const r = (cambios: Partial<Respuestas> = {}): Respuestas => ({
  familia: 'Gourmand',
  ocasion: 'Noche',
  tope: null,
  ...cambios,
});
const slugs = (ps: ProductoCliente[], respuestas = r()) =>
  recomendar(ps, respuestas).opciones.map((o) => o.producto.slug);
const motivo = (producto: ProductoCliente, respuestas = r()) =>
  recomendar([producto], respuestas).opciones[0]?.motivo;

describe('recomendar', () => {
  it('ranks family over occasion, then featured, then catalog order', () => {
    const ps = [
      p('ocasion', { familia: 'Floral' }),
      p('familia', { ocasiones: [] }),
      p('completo'),
      p('destacado', { destacado: true }),
    ];
    expect(slugs(ps)).toEqual(['destacado', 'completo', 'familia']);
    expect(slugs(ps.slice(0, 3))).toEqual(['completo', 'familia', 'ocasion']);
  });
  it('needs at least one match when a preference was given', () => {
    const ajeno = p('ajeno', { familia: 'Floral', ocasiones: ['Diario'] });
    expect(slugs([ajeno])).toEqual([]);
    expect(slugs([ajeno], r({ familia: null }))).toEqual([]);
    expect(slugs([ajeno], r({ ocasion: null }))).toEqual([]);
  });
  it('never offers what is over budget, sold out, unpriced or unclassified', () => {
    const ps = [
      p('caro', { variantes: [v({ precio: 180001 })] }),
      p('agotado', { variantes: [v({ disponible: false })] }),
      p('sin-precio', { variantes: [v({ precio: null })] }),
      p('sin-familia', { familia: null }),
      p('justo', { variantes: [v({ precio: 180000 })] }),
    ];
    expect(slugs(ps, r({ tope: 180000 }))).toEqual(['justo']);
  });
  it('picks the cheapest buyable size within the budget', () => {
    const dos = p('dos', {
      variantes: [
        v({ sku: 'grande', ml: 200, precio: 250000 }),
        v({ sku: 'agotado', ml: 30, precio: 90000, disponible: false }),
        v({ sku: 'chico', ml: 100, precio: 190000 }),
      ],
    });
    for (const tope of [null, 200000]) {
      expect(recomendar([dos], r({ tope })).opciones[0]?.variante.sku).toBe('chico');
    }
    expect(recomendar([dos], r({ tope: 180000 })).opciones).toEqual([]);
  });
  it('returns at most three classified products without preferences', () => {
    const ps = [p('nula', { familia: null }), p('a'), p('b'), p('c'), p('d')];
    expect(slugs(ps, { familia: null, ocasion: null, tope: null })).toEqual(['a', 'b', 'c']);
  });
  it('counts every family-less product, whatever the answers', () => {
    const ps = [p('a'), p('b', { familia: null, variantes: [v({ precio: null })] })];
    for (const respuestas of [r(), r({ familia: 'Floral', tope: 180000 })]) {
      expect(recomendar(ps, respuestas).sinClasificar).toBe(1);
    }
  });
  it.each([
    ['Diario', 'para el diario'],
    ['Noche', 'para la noche'],
    ['Cita', 'para una cita'],
    ['Evento especial', 'para un evento especial'],
    ['Oficina', 'para la oficina'],
  ])('words the occasion %s naturally', (ocasion, frase) => {
    expect(motivo(p('a', { ocasiones: [ocasion] }), r({ familia: null, ocasion }))).toBe(
      `Funciona ${frase}. 100 ml por $170.000.`,
    );
  });
  it('states only what is true about each match', () => {
    const fin = '100 ml por $170.000.';
    expect(motivo(p('a'))).toBe(`Es de la familia gourmand y funciona para la noche. ${fin}`);
    expect(motivo(p('a'), r({ ocasion: 'Oficina' }))).toBe(
      `Es de la familia gourmand, pero no está clasificado para la oficina. ${fin}`,
    );
    expect(motivo(p('a', { familia: 'Ambarada' }))).toBe(
      `Funciona para la noche, pero es de la familia ambarada. ${fin}`,
    );
    expect(motivo(p('a'), r({ ocasion: null }))).toBe(`Es de la familia gourmand. ${fin}`);
    expect(motivo(p('a'), r({ familia: null }))).toBe(`Funciona para la noche. ${fin}`);
    expect(motivo(p('a'), r({ familia: null, ocasion: null }))).toBe(
      `Es de la familia gourmand. ${fin}`,
    );
  });
});

describe('opciones', () => {
  const faltan = (valores: (string | null)[], opciones: { valor: string }[]) =>
    valores.filter((x) => x !== null && !opciones.some((o) => o.valor === x));

  it('offers every family and occasion in the catalog', () => {
    expect(
      faltan(
        productosJson.map((x) => x.familia),
        FAMILIAS,
      ),
    ).toEqual([]);
    expect(
      faltan(
        productosJson.flatMap((x) => x.ocasiones),
        OCASIONES,
      ),
    ).toEqual([]);
  });
  it('offers the three budgets', () => {
    expect(TOPES).toEqual([180000, 200000, 230000]);
  });
});
