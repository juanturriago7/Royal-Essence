import { existsSync } from 'node:fs';
import { z } from 'astro/zod';
import { describe, expect, it } from 'vitest';
import productosJson from '../../src/content/productos.json';
import promocionesJson from '../../src/content/promociones.json';
import { carrusel, tienda } from '../../src/lib/config';
import { crearEsquemaCarrusel, esquemaProducto, esquemaPromocion } from '../../src/lib/esquemas';

const productos = z.array(esquemaProducto(z.string())).parse(productosJson);
const variantes = productos.flatMap((p) => p.variantes);
const repetidos = (v: string[]) => v.filter((x, i) => v.indexOf(x) !== i);

describe('catálogo', () => {
  it('has unique slugs, SKUs and references', () => {
    expect(repetidos(productos.map((p) => p.slug))).toEqual([]);
    expect(repetidos(variantes.map((v) => v.sku))).toEqual([]);
    expect(repetidos(variantes.map((v) => v.ref))).toEqual([]);
  });
  it('has every photo on disk', () => {
    const rutas = productos.flatMap((p) => p.imagenes).map((r) => r.replace('../', 'src/'));
    expect(rutas.filter((r) => !existsSync(r))).toEqual([]);
  });
});

describe('configuración', () => {
  it('has valid promotions that cite existing references', () => {
    const refs = new Set(variantes.map((v) => v.ref));
    const promos = z.array(esquemaPromocion).parse(promocionesJson);
    expect(promos.flatMap((p) => p.referencias).filter((r) => !refs.has(r.ref))).toEqual([]);
  });
  it('has every carousel cut-out on disk', () => {
    const piezas = [...Object.values(carrusel.productos), ...Object.values(carrusel.ofertas)];
    expect(piezas.filter((p) => !existsSync(`src/assets/recortes/${p.recorte}`))).toEqual([]);
  });
  it('rejects a carousel slug that is not in the catalog', () => {
    expect(crearEsquemaCarrusel(new Set(['otro'])).safeParse(carrusel).success).toBe(false);
  });
  it('keeps unknown policies empty', () => {
    expect(tienda.whatsapp.numero).toMatch(/^57/);
    expect(Object.values(tienda.condiciones)).not.toContain('');
  });
});
