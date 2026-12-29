// Validated site configuration. Importing this module runs the validation.
import carruselJson from '../config/carrusel.json';
import contenidoJson from '../config/contenido.json';
import legalJson from '../config/legal.json';
import marcaJson from '../config/marca.json';
import medicionJson from '../config/medicion.json';
import preguntasJson from '../config/preguntas.json';
import tiendaJson from '../config/tienda.json';
import productosJson from '../content/productos.json';
import {
  crearEsquemaCarrusel,
  crearEsquemaLegal,
  esquemaContenido,
  esquemaMarca,
  esquemaMedicion,
  esquemaPreguntas,
  esquemaTienda,
} from './esquemas';
import { exigirUnicos } from './productos';

// Checked on the raw file: the content collection has already dropped repeated ids.
exigirUnicos(productosJson);

const slugs = new Set(productosJson.map((p) => p.slug));

export const marca = esquemaMarca.parse(marcaJson);
export const tienda = esquemaTienda.parse(tiendaJson);
export const contenido = esquemaContenido.parse(contenidoJson);
export const legal = crearEsquemaLegal(tienda.condiciones).parse(legalJson);
export const medicion = esquemaMedicion.parse(medicionJson);
export const carrusel = crearEsquemaCarrusel(slugs).parse(carruselJson);

const { calle, ciudad } = tienda.direccion;
export const preguntas = esquemaPreguntas.parse(preguntasJson).map((p) => ({
  ...p,
  respuesta: p.respuesta.replaceAll('{direccion}', () => `${calle}, ${ciudad}`),
}));

for (const clave of ['protagonista', 'anatomia'] as const) {
  if (!slugs.has(tienda[clave])) {
    throw new Error(`tienda.json: ${clave} cita un producto inexistente (${tienda[clave]})`);
  }
}
