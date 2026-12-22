// Validated site configuration. Importing this module runs the validation.
import carruselJson from '../config/carrusel.json';
import contenidoJson from '../config/contenido.json';
import marcaJson from '../config/marca.json';
import tiendaJson from '../config/tienda.json';
import productosJson from '../content/productos.json';
import { crearEsquemaCarrusel, esquemaContenido, esquemaMarca, esquemaTienda } from './esquemas';
import { exigirUnicos } from './productos';

// Checked on the raw file: the content collection has already dropped repeated ids.
exigirUnicos(productosJson);

const slugs = new Set(productosJson.map((p) => p.slug));

export const marca = esquemaMarca.parse(marcaJson);
export const tienda = esquemaTienda.parse(tiendaJson);
export const contenido = esquemaContenido.parse(contenidoJson);
export const carrusel = crearEsquemaCarrusel(slugs).parse(carruselJson);

for (const clave of ['protagonista', 'anatomia'] as const) {
  if (!slugs.has(tienda[clave])) {
    throw new Error(`tienda.json: ${clave} cita un producto inexistente (${tienda[clave]})`);
  }
}
