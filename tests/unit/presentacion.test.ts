import { describe, expect, it } from 'vitest';
import type { Variante } from '../../src/lib/esquemas';
import { formatearPrecio, textoPrecio } from '../../src/lib/precios';
import {
  altFoto,
  altProducto,
  conNota,
  destacados,
  estadoVariante,
  marcasDe,
  slugMarca,
  textoTamanos,
  type DatosProducto,
} from '../../src/lib/productos';
import { segmentar, textoPlano } from '../../src/lib/textos';
import { enlaceWhatsapp, mensajeConsulta } from '../../src/lib/whatsapp';

const v = (cambios: Partial<Variante> = {}): Variante => ({
  sku: 'X-100',
  ref: 'RE-900',
  ml: 100,
  precio: 170000,
  disponible: true,
  ...cambios,
});
const p = (cambios: Partial<DatosProducto> = {}): DatosProducto => ({
  id: 'casa-prueba',
  slug: 'casa-prueba',
  marca: 'Casa',
  nombre: 'Prueba',
  categoria: 'Árabes',
  genero: 'Unisex',
  concentracion: 'Eau de Parfum',
  familia: null,
  descripcion: 'Texto.',
  notasSalida: [],
  notasCorazon: [],
  notasFondo: [],
  ocasiones: [],
  alias: [],
  busqueda: null,
  variantes: [v()],
  destacado: false,
  ordenEditorial: 1,
  fotoPendiente: false,
  ...cambios,
});
const dos = [v({ ml: 60, precio: 195000 }), v({ precio: 254000 })];

describe('precios', () => {
  it('formats COP without spaces or decimals', () => {
    expect(formatearPrecio(170000)).toBe('$170.000');
    expect(formatearPrecio(1250000)).toBe('$1.250.000');
  });
  it('summarizes variant prices', () => {
    expect(textoPrecio([v()])).toBe('$170.000');
    expect(textoPrecio(dos)).toBe('Desde $195.000');
    expect(textoPrecio([v(), v()])).toBe('$170.000');
    expect(textoPrecio([v({ precio: null })])).toBe('Precio por confirmar');
    expect(textoPrecio([v({ precio: null }), v()])).toBe('Desde $170.000');
  });
});

describe('productos', () => {
  it('describes sizes and alt text', () => {
    expect(textoTamanos(dos)).toBe('60 ml y 100 ml');
    expect(altProducto(p())).toBe('Casa Prueba, 100 ml');
  });
  it('says in the photo alt text that the photo is pending', () => {
    expect(altFoto(p())).toBe('Casa Prueba, 100 ml');
    expect(altFoto(p({ fotoPendiente: true }))).toBe('Casa Prueba, 100 ml (foto pendiente)');
  });
  it('maps availability, including unknown', () => {
    expect([true, false, null].map((d) => estadoVariante(v({ disponible: d })))).toEqual([
      'Disponible',
      'Agotado',
      'Disponibilidad por confirmar',
    ]);
  });
  it('builds brand slugs and counts', () => {
    expect(slugMarca('Maison Alhambra')).toBe('maison-alhambra');
    expect(slugMarca(' Café  Ñandú ')).toBe('cafe-nandu');
    expect(marcasDe([p({ marca: 'Zeta' }), p({ marca: 'Alfa' }), p({ marca: 'Zeta' })])).toEqual([
      { nombre: 'Alfa', slug: 'alfa', total: 1 },
      { nombre: 'Zeta', slug: 'zeta', total: 2 },
    ]);
    expect(() => marcasDe([p({ marca: 'Rave' }), p({ marca: 'RAVE' })])).toThrow(/rave/);
  });
  it('finds a note ignoring accents and case, only in the given moment', () => {
    const lista = [
      p({ slug: 'a', notasSalida: ['BERGAMOTA'] }),
      p({ slug: 'b', notasFondo: ['Bergamota'] }),
      p({ slug: 'c', notasSalida: ['Limón', 'Bergamóta'] }),
      p({ slug: 'd', notasSalida: ['Bergamota confitada'] }),
    ];
    expect(conNota(lista, 'notasSalida', 'bergamota').map((x) => x.slug)).toEqual(['a', 'c']);
    expect(conNota(lista, 'notasCorazon', 'bergamota')).toEqual([]);
  });
  it('picks featured products in editorial order without mutating the input', () => {
    const lista = [3, 1, 2].map((n) => p({ destacado: n !== 2, ordenEditorial: n }));
    expect(destacados(lista, 8).map((x) => x.ordenEditorial)).toEqual([1, 3]);
    expect(destacados(lista, 1)).toHaveLength(1);
    expect(lista.map((x) => x.ordenEditorial)).toEqual([3, 1, 2]);
  });
});

describe('textos y WhatsApp', () => {
  it('parses line breaks and emphasis', () => {
    expect(segmentar('La *colección*')).toEqual([
      [
        { texto: 'La ', enfasis: false },
        { texto: 'colección', enfasis: true },
      ],
    ]);
    expect(segmentar('a\nb')).toHaveLength(2);
    expect(textoPlano('Una\nque deje *firma*.')).toBe('Una que deje firma.');
  });
  it('builds an encoded inquiry link', () => {
    const url = new URL(enlaceWhatsapp('573000000000', mensajeConsulta('Hola:', p())));
    expect(url.origin + url.pathname).toBe('https://wa.me/573000000000');
    expect(url.searchParams.get('text')).toBe('Hola:\nCasa Prueba, 100 ml (RE-900)');
  });
});
