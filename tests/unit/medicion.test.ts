import { describe, expect, it } from 'vitest';
import { articulo, datosEvento } from '../../src/lib/medicion';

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
});
