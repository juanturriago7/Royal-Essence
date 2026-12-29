import { describe, expect, it } from 'vitest';
import type { Linea } from '../../src/lib/bolsa';
import { costoEnvio, limpiarCiudad } from '../../src/lib/envio';
import { enlaceWhatsapp, mensajePedido, type Pedido } from '../../src/lib/whatsapp';

const linea: Linea = {
  sku: 'LATTAFA-KHAMRAH-100',
  ref: 'RE-019',
  slug: 'lattafa-khamrah',
  marca: 'Lattafa',
  nombre: 'Khamrah',
  ml: 100,
  precio: 170000,
  cantidad: 2,
  alt: 'Lattafa Khamrah, 100 ml',
  imagen: { src: '/khamrah.webp', ancho: 400, alto: 500 },
};

const pedido: Pedido = {
  saludo: 'Hola, {marca}. Quisiera confirmar este pedido:',
  cierre: '¿Me confirman disponibilidad, envío y medios de pago?',
  marca: 'Royal Essence',
  lineas: [linea],
  descuento: null,
  ciudad: 'Bogotá',
  envio: null,
};

const conDescuento: Pedido = {
  ...pedido,
  lineas: [
    { ...linea, nombre: 'A', ref: 'RE-078', precio: 185000, cantidad: 1 },
    { ...linea, nombre: 'B', ref: 'RE-077', precio: 184000, cantidad: 1 },
  ],
  descuento: { id: 'dia-noche', titulo: 'Día y noche', valor: 30000 },
};

const cuerpo = (p: Pedido) => mensajePedido(p).split('\n\n')[2]!.split('\n');

describe('mensajePedido', () => {
  it('writes the whole order', () => {
    expect(mensajePedido(pedido)).toBe(
      [
        'Hola, Royal Essence. Quisiera confirmar este pedido:',
        '',
        '2 x Lattafa Khamrah, 100 ml (RE-019): $340.000',
        '',
        'Subtotal: $340.000',
        'Ciudad: Bogotá',
        'Envío: por confirmar',
        '',
        '¿Me confirman disponibilidad, envío y medios de pago?',
      ].join('\n'),
    );
  });
  it('shows the discount and the total without shipping', () => {
    expect(cuerpo(conDescuento)).toEqual([
      'Subtotal: $369.000',
      'Descuento (Día y noche): -$30.000',
      'Total sin envío: $339.000',
      'Ciudad: Bogotá',
      'Envío: por confirmar',
    ]);
  });
  it('adds the total when there is a shipping rate, even a free one', () => {
    expect(cuerpo({ ...pedido, envio: 12000 }).slice(-2)).toEqual([
      'Envío: $12.000',
      'Total: $352.000',
    ]);
    expect(cuerpo({ ...conDescuento, envio: 12000 }).at(-1)).toBe('Total: $351.000');
    expect(cuerpo({ ...pedido, envio: 0 }).slice(-2)).toEqual(['Envío: $0', 'Total: $340.000']);
  });
  it('keeps the city on one line and marks a missing one', () => {
    expect(cuerpo({ ...pedido, ciudad: '  Santa \n Marta ' })).toContain('Ciudad: Santa Marta');
    expect(cuerpo({ ...pedido, ciudad: '   ' })).toContain('Ciudad: por confirmar');
  });
  it('survives the WhatsApp URL', () => {
    const mensaje = mensajePedido({
      ...pedido,
      lineas: [{ ...linea, nombre: 'Café & Oud #1 + más' }],
    });
    const url = new URL(enlaceWhatsapp('573000000000', mensaje));
    expect(url.searchParams.get('text')).toBe(mensaje);
  });
});

describe('envío', () => {
  const tarifas = [{ ciudad: 'Bogotá', costo: 12000 }];
  it('finds a rate ignoring accents, case and spaces', () => {
    expect(costoEnvio('bogota', tarifas)).toBe(12000);
    expect(costoEnvio('  BOGOTÁ ', tarifas)).toBe(12000);
  });
  it('knows no rate for other or empty cities', () => {
    expect(costoEnvio('Cali', tarifas)).toBeNull();
    expect(costoEnvio('', tarifas)).toBeNull();
    expect(costoEnvio('bogota', [])).toBeNull();
  });
  it('never cuts an emoji in half, so the WhatsApp URL can be built', () => {
    for (const texto of [
      `${'a'.repeat(59)}\u{1F334}`,
      `${'a'.repeat(59)}\u{1F334}b`,
      'Cali\uD83C',
    ]) {
      const ciudad = limpiarCiudad(texto);
      expect(() => enlaceWhatsapp('573000000000', ciudad)).not.toThrow();
    }
    expect(limpiarCiudad(`${'a'.repeat(59)}\u{1F334}b`)).toBe(`${'a'.repeat(59)}\u{1F334}`);
    expect(limpiarCiudad('Cali \uD83C')).toBe('Cali');
  });
  it('cleans the city', () => {
    expect(limpiarCiudad('  San \t José\n del   Guaviare ')).toBe('San José del Guaviare');
    expect(limpiarCiudad('a'.repeat(80))).toHaveLength(60);
    expect(limpiarCiudad(`${'a'.repeat(59)} bcd`)).toBe('a'.repeat(59));
  });
});
