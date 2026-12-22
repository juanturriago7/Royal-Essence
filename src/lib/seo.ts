// Titles, descriptions and JSON-LD. Pure helpers: tests run them in plain Node.
import type { Marca, Tienda } from './esquemas';
import { textoTamanos, type DatosProducto, type MarcaCatalogo, type Miga } from './productos';

export interface Meta {
  titulo: string;
  descripcion: string;
}

const contexto = 'https://schema.org';

export function metaProducto(p: DatosProducto, m: Marca): Meta {
  return {
    titulo: `${p.nombre} de ${p.marca} | ${m.nombre}`,
    descripcion: `${p.marca} ${p.nombre}, ${p.concentracion} de ${textoTamanos(p.variantes)}. ${p.descripcion}`,
  };
}

export function metaMarca(mc: MarcaCatalogo, m: Marca): Meta {
  const total = mc.total === 1 ? '1 perfume' : `${mc.total} perfumes`;
  return {
    titulo: `Perfumes ${mc.nombre} | ${m.nombre}`,
    descripcion: `${total} de ${mc.nombre} en ${m.nombre}, con precio y disponibilidad.`,
  };
}

// Null without any priced variant: Google requires offers in a Product.
export function jsonLdProducto(p: DatosProducto, url: string, imagen: string): object | null {
  const offers = p.variantes.flatMap((v) =>
    v.precio === null
      ? []
      : [
          {
            '@type': 'Offer',
            sku: v.sku,
            price: v.precio,
            priceCurrency: 'COP',
            url,
            ...(v.disponible === null
              ? {}
              : { availability: `${contexto}/${v.disponible ? 'InStock' : 'OutOfStock'}` }),
          },
        ],
  );
  if (offers.length === 0) return null;
  const unica = p.variantes.length === 1 ? p.variantes[0] : undefined;
  return {
    '@context': contexto,
    '@type': 'Product',
    name: `${p.marca} ${p.nombre}`,
    description: p.descripcion,
    brand: { '@type': 'Brand', name: p.marca },
    ...(p.fotoPendiente ? {} : { image: [imagen] }),
    url,
    ...(unica ? { sku: unica.sku } : {}),
    offers,
  };
}

export function jsonLdMigas(migas: Miga[], sitio: URL): object {
  return {
    '@context': contexto,
    '@type': 'BreadcrumbList',
    itemListElement: migas.map((miga, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: miga.nombre,
      item: new URL(miga.ruta, sitio).href,
    })),
  };
}

export function jsonLdTienda(m: Marca, t: Tienda, url: string, imagen: string): object {
  return {
    '@context': contexto,
    '@type': 'Store',
    name: m.nombre,
    url,
    image: imagen,
    telephone: `+${t.whatsapp.numero}`,
    email: t.contacto.correo,
    address: {
      '@type': 'PostalAddress',
      streetAddress: t.direccion.calle,
      addressLocality: t.direccion.ciudad,
      addressCountry: 'CO', // the site is es-CO and sells in COP only
    },
    sameAs: [
      `https://www.instagram.com/${t.contacto.instagram}`,
      `https://www.tiktok.com/@${t.contacto.tiktok}`,
    ],
  };
}

// "<" is escaped so that no value can close the <script> tag.
export function serializarJsonLd(datos: object): string {
  return JSON.stringify(datos).replaceAll('<', '\\u003c');
}
