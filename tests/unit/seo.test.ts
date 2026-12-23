import { describe, expect, it } from 'vitest';
import { marca, tienda } from '../../src/lib/config';
import type { Variante } from '../../src/lib/esquemas';
import type { DatosProducto } from '../../src/lib/productos';
import {
  jsonLdMigas,
  jsonLdProducto,
  jsonLdTienda,
  metaMarca,
  metaProducto,
  serializarJsonLd,
} from '../../src/lib/seo';

const v = (cambios: Partial<Variante> = {}): Variante => ({
  sku: 'X-100',
  ref: 'RE-900',
  ml: 100,
  precio: 170000,
  disponible: true,
  ...cambios,
});
const p = (variantes: Variante[]): DatosProducto => ({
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
  variantes,
  destacado: false,
  ordenEditorial: 1,
  fotoPendiente: false,
});
const url = 'https://ejemplo.test/perfumes/casa-prueba/';
const imagen = 'https://ejemplo.test/a.jpg';

describe('meta', () => {
  it('describes a product and a brand', () => {
    expect(metaProducto(p([v()]), marca)).toEqual({
      titulo: 'Prueba de Casa | Royal Essence',
      descripcion: 'Casa Prueba, Eau de Parfum de 100 ml. Texto.',
    });
    expect(metaMarca({ nombre: 'Casa', slug: 'casa', total: 1 }, marca)).toEqual({
      titulo: 'Perfumes Casa | Royal Essence',
      descripcion: '1 perfume de Casa en Royal Essence, con precio y disponibilidad.',
    });
    expect(metaMarca({ nombre: 'Casa', slug: 'casa', total: 2 }, marca).descripcion).toMatch(
      /^2 perfumes/,
    );
  });
});

describe('jsonLdProducto', () => {
  it('creates one offer per priced variant', () => {
    expect(
      jsonLdProducto(p([v({ ml: 60, sku: 'X-60' }), v({ disponible: false })]), url, imagen),
    ).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Casa Prueba',
      brand: { '@type': 'Brand', name: 'Casa' },
      image: [imagen],
      url,
      offers: [
        {
          '@type': 'Offer',
          sku: 'X-60',
          price: 170000,
          priceCurrency: 'COP',
          url,
          availability: 'https://schema.org/InStock',
        },
        { '@type': 'Offer', sku: 'X-100', availability: 'https://schema.org/OutOfStock' },
      ],
    });
  });
  it('emits no Product at all without any price', () => {
    expect(jsonLdProducto(p([v({ precio: null })]), url, imagen)).toBeNull();
  });
  it('omits the image while the photo is pending', () => {
    const datos = jsonLdProducto({ ...p([v()]), fotoPendiente: true }, url, imagen);
    expect(datos).not.toHaveProperty('image');
    expect(datos).toHaveProperty('offers');
  });
  it('omits unknown availability', () => {
    const datos = JSON.stringify(jsonLdProducto(p([v({ disponible: null })]), url, imagen));
    expect(datos).toContain('"offers"');
    expect(datos).not.toContain('availability');
  });
});

describe('other structured data', () => {
  it('numbers breadcrumbs with absolute URLs', () => {
    const migas = [
      { nombre: 'Inicio', ruta: '/' },
      { nombre: 'Perfumes', ruta: '/perfumes/' },
    ];
    expect(jsonLdMigas(migas, new URL('https://ejemplo.test'))).toMatchObject({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Inicio', item: 'https://ejemplo.test/' },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Perfumes',
          item: 'https://ejemplo.test/perfumes/',
        },
      ],
    });
  });
  it('describes the store and hides unknown hours', () => {
    const sinHorario = { ...tienda, contacto: { ...tienda.contacto, horario: null } };
    const datos = jsonLdTienda(marca, sinHorario, 'https://ejemplo.test/', imagen);
    expect(datos).toMatchObject({
      '@type': 'Store',
      name: 'Royal Essence',
      telephone: `+${tienda.whatsapp.numero}`,
      address: { '@type': 'PostalAddress', addressLocality: 'Bogotá', addressCountry: 'CO' },
    });
    expect(datos).not.toHaveProperty('openingHours');
  });
  it('cannot close the script tag', () => {
    const texto = serializarJsonLd({ a: '</script>' });
    expect(texto).not.toContain('<');
    expect(JSON.parse(texto)).toEqual({ a: '</script>' });
  });
});
