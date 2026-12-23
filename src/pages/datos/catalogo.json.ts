import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import { getCollection } from 'astro:content';
import { obtenerProductos } from '../../lib/catalogo';
import type { CatalogoCliente } from '../../lib/catalogoCliente';
import { altFoto } from '../../lib/productos';

// Built once. The browser loads it only when it needs the catalog.
export const GET: APIRoute = async () => {
  const productos = await Promise.all(
    (await obtenerProductos()).map(async (p) => {
      const imagen = await getImage({ src: p.imagenes[0]!, width: 400, format: 'webp' });
      return {
        slug: p.slug,
        marca: p.marca,
        nombre: p.nombre,
        concentracion: p.concentracion,
        familia: p.familia,
        ocasiones: p.ocasiones,
        destacado: p.destacado,
        alt: altFoto(p),
        imagen: {
          src: imagen.src,
          ancho: Number(imagen.attributes['width']),
          alto: Number(imagen.attributes['height']),
        },
        variantes: p.variantes,
      };
    }),
  );
  // Nothing about an unapproved promotion may leave the source file.
  const promociones = (await getCollection('promociones'))
    .map((e) => e.data)
    .filter((p) => p.aprobada);
  return Response.json({ productos, promociones } satisfies CatalogoCliente);
};
