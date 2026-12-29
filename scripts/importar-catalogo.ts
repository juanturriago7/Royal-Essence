// One-off import of the demo catalog. Afterwards the repo's JSON is the source of truth.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'astro/zod';
import { esquemaContenido } from '../src/lib/esquemas.ts';
import {
  crearReporte,
  normalizarCarrusel,
  normalizarMarca,
  normalizarProducto,
  normalizarPromocion,
  normalizarTienda,
} from './lib/normalizar.ts';

const ORIGEN = 'https://royal-essence-demo.pages.dev/';
const SIMULTANEAS = 8;
const raiz = join(import.meta.dirname, '..');

if (existsSync(join(raiz, 'src/content/productos.json')) && !process.argv.includes('--forzar')) {
  console.error(
    'src/content/productos.json ya existe y es la fuente de verdad. ' +
      'Usa --forzar solo si quieres sobrescribir los cambios hechos en el repositorio.',
  );
  process.exit(1);
}

async function pedir(ruta: string) {
  const url = new URL(ruta, ORIGEN);
  const respuesta = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!respuesta.ok) throw new Error(`${url}: respondió ${respuesta.status}`);
  return respuesta;
}

const leerJson = async (ruta: string): Promise<unknown> =>
  JSON.parse(await (await pedir(ruta)).text());

// The host answers missing files with 200 and the home page HTML, so the type is checked.
async function descargarImagen(ruta: string) {
  const respuesta = await pedir(ruta);
  const tipo = respuesta.headers.get('content-type') ?? '';
  if (!tipo.startsWith('image/')) {
    throw new Error(`${respuesta.url}: se esperaba una imagen y llegó "${tipo}"`);
  }
  return Buffer.from(await respuesta.arrayBuffer());
}

const [datos, brand, cliente, store, content, carruselCrudo] = await Promise.all(
  [
    'data/products.json',
    'config/brand.json',
    'config/cliente.json',
    'config/store.json',
    'config/content.json',
    'config/carrusel.json',
  ].map(leerJson),
);

const esquemaObjetos = z.array(z.record(z.string(), z.unknown()));
const crudos = z.object({ productos: esquemaObjetos }).parse(datos).productos;
const productos = crudos.map((crudo) => {
  try {
    return normalizarProducto(crudo);
  } catch (error) {
    throw new Error(`Producto inválido: ${String(crudo['slug'])}`, { cause: error });
  }
});
const promociones = z
  .object({ promociones: esquemaObjetos })
  .parse(cliente)
  .promociones.map(normalizarPromocion);
const marca = normalizarMarca(brand);
const tienda = normalizarTienda(store, cliente);
const contenido = esquemaContenido.parse(content);
const carrusel = normalizarCarrusel(carruselCrudo, new Set(productos.map((p) => p.slug)));

// [path on the demo, path in the repo]
const imagenes = new Map<string, string>();
const enProductos = z.array(z.object({ imagenes: z.array(z.string()) })).parse(crudos);
for (const ruta of enProductos.flatMap((p) => p.imagenes)) {
  imagenes.set(ruta, `src/assets/productos/${ruta.split('/').at(-1)}`);
}
const piezas = z.record(z.string(), z.object({ recorte: z.string() }));
const conRecortes = z.object({ productos: piezas, ofertas: piezas }).parse(carruselCrudo);
for (const { recorte } of [
  ...Object.values(conRecortes.productos),
  ...Object.values(conRecortes.ofertas),
]) {
  imagenes.set(recorte, `src/assets/recortes/${recorte.split('/').at(-1)}`);
}
imagenes.set('img/marca/logo.webp', 'src/assets/marca/logo.webp');
imagenes.set('img/marca/monograma-s.webp', 'src/assets/marca/monograma.webp');
imagenes.set('og.jpg', 'src/assets/marca/og.jpg');
imagenes.set('favicon.svg', 'public/favicon.svg');
imagenes.set('apple-touch-icon.png', 'public/apple-touch-icon.png');

// Everything is downloaded before writing, so a failure leaves the repo untouched.
const archivos: [string, Buffer | string][] = [];
const pendientes = [...imagenes];
for (let i = 0; i < pendientes.length; i += SIMULTANEAS) {
  const tanda = pendientes.slice(i, i + SIMULTANEAS);
  archivos.push(
    ...(await Promise.all(
      tanda.map(async ([origen, destino]): Promise<[string, Buffer]> => [
        destino,
        await descargarImagen(origen),
      ]),
    )),
  );
}

const json = (datos: unknown) => `${JSON.stringify(datos, null, 2)}\n`;
archivos.push(
  ['src/config/marca.json', json(marca)],
  ['src/config/tienda.json', json(tienda)],
  ['src/config/contenido.json', json(contenido)],
  ['src/config/carrusel.json', json(carrusel)],
  ['src/content/promociones.json', json(promociones)],
  ['docs/reporte-catalogo.md', crearReporte(productos)],
  // Last: its presence is what blocks a second import.
  ['src/content/productos.json', json(productos)],
);

for (const [destino, contenidoArchivo] of archivos) {
  const ruta = join(raiz, destino);
  await mkdir(dirname(ruta), { recursive: true });
  await writeFile(ruta, contenidoArchivo);
}

const variantes = productos.flatMap((p) => p.variantes);
const contar = (filtro: (p: (typeof productos)[number]) => boolean) =>
  productos.filter(filtro).length;
console.log(
  [
    `productos: ${productos.length}`,
    `variantes: ${variantes.length}`,
    `marcas: ${new Set(productos.map((p) => p.marca)).size}`,
    `sin familia: ${contar((p) => p.familia === null)}`,
    `sin notas: ${contar((p) => !p.notasSalida.length && !p.notasCorazon.length && !p.notasFondo.length)}`,
    `sin precio: ${variantes.filter((v) => v.precio === null).length}`,
    `foto pendiente: ${contar((p) => p.fotoPendiente)}`,
    `destacados: ${contar((p) => p.destacado)}`,
  ].join('\n'),
);
