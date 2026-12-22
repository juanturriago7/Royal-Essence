// Pure raw -> clean mapping and report. Every result is parsed with its schema.
import { z } from 'astro/zod';
import {
  crearEsquemaCarrusel,
  esquemaMarca,
  esquemaProducto,
  esquemaPromocion,
  esquemaTienda,
  type ProductoFuente,
} from '../../src/lib/esquemas.ts';

type Objeto = Record<string, unknown>;

const esquemaObjeto = z.record(z.string(), z.unknown());
const objeto = (v: unknown): Objeto => esquemaObjeto.parse(v);
const lista = (v: unknown): Objeto[] => z.array(esquemaObjeto).parse(v);
const sin = (o: Objeto, clave: string): Objeto =>
  Object.fromEntries(Object.entries(o).filter(([k]) => k !== clave));
const vacioANull = (v: unknown) => (v === '' ? null : v);
const archivo = (ruta: unknown) => z.string().parse(ruta).split('/').at(-1);

export function normalizarProducto(crudo: unknown): ProductoFuente {
  // Derived fields (miniatura, stock) are dropped; unknown ones make the schema fail.
  const resto = sin(objeto(crudo), 'miniatura');
  return esquemaProducto(z.string()).parse({
    ...resto,
    familia: vacioANull(resto['familia']),
    busqueda: vacioANull(resto['busqueda']),
    imagenes: z
      .array(z.string())
      .parse(resto['imagenes'])
      .map((ruta) => `../assets/productos/${archivo(ruta)}`),
    variantes: lista(resto['variantes']).map((v) => sin(v, 'stock')),
    fotoPendiente: resto['fotoPendiente'] ?? false,
  });
}

export function normalizarPromocion(cruda: unknown) {
  const p = objeto(cruda);
  return esquemaPromocion.parse({
    ...p,
    desde: vacioANull(p['desde']),
    hasta: vacioANull(p['hasta']),
    condiciones: vacioANull(p['condiciones']),
  });
}

export function normalizarMarca(brand: unknown) {
  return esquemaMarca.parse(sin(objeto(brand), 'anio'));
}

export function normalizarTienda(store: unknown, cliente: unknown) {
  const s = objeto(store);
  const c = objeto(cliente);
  const contacto = objeto(s['contacto']);
  const local = objeto(c['tienda']);
  const condiciones = objeto(s['condiciones']);
  return esquemaTienda.parse({
    moneda: s['moneda'],
    protagonista: s['protagonista'],
    anatomia: s['anatomia'],
    whatsapp: s['whatsapp'],
    contacto: { ...contacto, horario: vacioANull(contacto['horario']) },
    direccion: { calle: local['direccion'], ciudad: local['ciudad'], pais: local['pais'] },
    envios: { tarifas: [] },
    condiciones: {
      pagos: vacioANull(condiciones['pagos']),
      envios: vacioANull(condiciones['envios']),
      cambios: vacioANull(condiciones['cambios']),
      garantia: vacioANull(objeto(c['politicas'])['garantia']),
    },
  });
}

export function normalizarCarrusel(carrusel: unknown, slugs: ReadonlySet<string>) {
  const c = objeto(carrusel);
  const piezas = (v: unknown) =>
    Object.fromEntries(
      Object.entries(objeto(v)).map(([slug, pieza]) => {
        const p = objeto(pieza);
        return [slug, { ...p, recorte: archivo(p['recorte']) }];
      }),
    );
  return crearEsquemaCarrusel(slugs).parse({
    portada: c['portada'],
    productos: piezas(c['productos']),
    ofertas: piezas(c['ofertas']),
  });
}

export function crearReporte(productos: ProductoFuente[]): string {
  const nombre = (p: ProductoFuente) => `${p.marca} ${p.nombre}`;
  const nombres = (filtro: (p: ProductoFuente) => boolean) => productos.filter(filtro).map(nombre);
  const variantes = (filtro: (v: ProductoFuente['variantes'][number]) => boolean) =>
    productos.flatMap((p) => p.variantes.filter(filtro).map((v) => `${nombre(p)} (${v.ref})`));
  const seccion = (titulo: string, items: string[]) =>
    [`## ${titulo} (${items.length})`, '', ...items.map((i) => `- ${i}`)].join('\n').trimEnd();

  const secciones = [
    seccion(
      'Sin familia olfativa ni ocasión',
      nombres((p) => !p.familia || p.ocasiones.length === 0),
    ),
    seccion(
      'Sin notas olfativas',
      nombres((p) => !p.notasSalida.length && !p.notasCorazon.length && !p.notasFondo.length),
    ),
    seccion(
      'Variantes sin precio',
      variantes((v) => v.precio === null),
    ),
    seccion(
      'Variantes no disponibles',
      variantes((v) => v.disponible === false),
    ),
    seccion(
      'Foto pendiente',
      nombres((p) => p.fotoPendiente),
    ),
  ];
  return `# Reporte del catálogo\n\nDatos que faltan según la importación.\n\n${secciones.join('\n\n')}\n`;
}
