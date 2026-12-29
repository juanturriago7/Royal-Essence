import { describe, expect, it } from 'vitest';
import { articulo, caducarCookies, datosEvento } from '../../src/lib/medicion';

const linea = {
  sku: 'A-100',
  marca: 'Casa',
  nombre: 'Perfume',
  ml: 100,
  precio: 170000,
  cantidad: 2,
  ref: 'RE-001',
  ciudad: 'Medellín', // nothing outside the listed fields may travel
};

describe('medición', () => {
  it('builds a GA4 item', () => {
    expect(articulo(linea)).toEqual({
      item_id: 'A-100',
      item_name: 'Perfume',
      item_brand: 'Casa',
      item_variant: '100 ml',
      price: 170000,
      quantity: 2,
    });
  });
  it('totals the items in COP, minus the discount', () => {
    const items = [articulo(linea), articulo({ ...linea, sku: 'B', precio: 90000, cantidad: 1 })];
    expect(datosEvento('begin_checkout', items, 30000)).toEqual({
      event: 'begin_checkout',
      ecommerce: { currency: 'COP', value: 400000, items },
    });
  });
  it('never carries the city', () => {
    for (const evento of ['view_item', 'add_to_cart', 'begin_checkout'] as const) {
      expect(JSON.stringify(datosEvento(evento, [articulo(linea)]))).not.toMatch(/medell|ciudad/i);
    }
  });
  it('expires only the tag cookies, on the host and its parent domains', () => {
    const cookie = '_ga=1; _ga_AB12=2; _gid=3; _gcl_au=4; _fbp=5; _fbc=6; sesion=7; _gato=8';
    const ordenes = caducarCookies(cookie.replace('; _gato=8', '; otra_ga=8'), 'www.tienda.test');
    const de = (nombre: string) => ordenes.filter((o) => o.startsWith(`${nombre}=;`));
    for (const nombre of ['_ga', '_ga_AB12', '_gid', '_gcl_au', '_fbp', '_fbc']) {
      expect(de(nombre).map((o) => o.split('; domain=')[1])).toEqual([
        undefined,
        'www.tienda.test',
        'tienda.test',
      ]);
    }
    expect(ordenes).toHaveLength(18);
    for (const orden of ordenes) expect(orden).toContain('max-age=0; path=/');
    expect(caducarCookies('_ga=1', 'localhost')).toEqual(['_ga=; max-age=0; path=/']);
    expect(caducarCookies('', 'tienda.test')).toEqual([]);
  });
});
