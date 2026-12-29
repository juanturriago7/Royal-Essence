// Catalog search, filtering and sorting. It ships to the browser: keep it free of Zod and data.
import { normalizar } from './normalizar';
import { marcasDe, slugMarca, type DatosProducto } from './productos';

export const SIN_CLASIFICAR = 'sin-clasificar';

const ORDENES = ['seleccion', 'precio-asc', 'precio-desc', 'marca'] as const;
const GENEROS = ['Hombre', 'Mujer', 'Unisex'] as const;
// Each range is (from, to] in COP; 'por-confirmar' stands for products without any price.
const RANGOS = {
  'hasta-180': [0, 180000],
  '180-200': [180000, 200000],
  '200-230': [200000, 230000],
  'mas-230': [230000, Infinity],
} as const;
const TRAMOS = [...(Object.keys(RANGOS) as (keyof typeof RANGOS)[]), 'por-confirmar'] as const;

export type Orden = (typeof ORDENES)[number];
export type TramoPrecio = (typeof TRAMOS)[number];

export interface EstadoFiltros {
  q: string;
  orden: Orden;
  genero: (typeof GENEROS)[number] | null;
  marca: string | null; // slug
  familia: string | null; // slug or SIN_CLASIFICAR
  categoria: string | null; // slug
  precio: TramoPrecio | null;
  disponibles: boolean;
  destacados: boolean;
  favoritos: boolean;
}

export interface IndiceProducto {
  slug: string;
  texto: string;
  marca: string;
  nombreMarca: string;
  genero: string;
  familia: string | null;
  categoria: string;
  precios: number[];
  disponible: boolean;
  destacado: boolean;
  orden: number; // position in obtenerProductos()
}

export interface Opcion {
  valor: string;
  nombre: string;
}

export interface OpcionesFiltros {
  marcas: Opcion[];
  familias: Opcion[];
  categorias: Opcion[];
}

export const ESTADO_INICIAL: EstadoFiltros = {
  q: '',
  orden: 'seleccion',
  genero: null,
  marca: null,
  familia: null,
  categoria: null,
  precio: null,
  disponibles: false,
  destacados: false,
  favoritos: false,
};

export function crearIndice(ps: DatosProducto[]): IndiceProducto[] {
  return ps.map((p, orden) => ({
    slug: p.slug,
    texto: normalizar([p.marca, p.nombre, ...p.alias, p.busqueda ?? ''].join(' ')),
    marca: slugMarca(p.marca),
    nombreMarca: p.marca,
    genero: p.genero,
    familia: p.familia === null ? null : slugMarca(p.familia),
    categoria: slugMarca(p.categoria),
    precios: p.variantes.flatMap((v) => (v.precio === null ? [] : [v.precio])),
    disponible: p.variantes.some((v) => v.disponible === true),
    destacado: p.destacado,
    orden,
  }));
}

function opciones(nombres: string[]): Opcion[] {
  const porSlug = new Map(nombres.map((nombre) => [slugMarca(nombre), nombre]));
  return [...porSlug]
    .map(([valor, nombre]) => ({ valor, nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

export function opcionesDe(ps: DatosProducto[]): OpcionesFiltros {
  return {
    marcas: marcasDe(ps).map((m) => ({ valor: m.slug, nombre: m.nombre })),
    familias: opciones(ps.flatMap((p) => (p.familia === null ? [] : [p.familia]))),
    categorias: opciones(ps.map((p) => p.categoria)),
  };
}

function uno<T extends string>(valor: string | null, validos: readonly T[]): T | null {
  return validos.find((v) => v === valor) ?? null;
}

export function leerEstado(params: URLSearchParams, opciones: OpcionesFiltros): EstadoFiltros {
  const valores = (lista: Opcion[]) => lista.map((o) => o.valor);
  return {
    q: params.get('q') ?? '',
    orden: uno(params.get('orden'), ORDENES) ?? 'seleccion',
    genero: uno(params.get('genero'), GENEROS),
    marca: uno(params.get('marca'), valores(opciones.marcas)),
    familia: uno(params.get('familia'), [...valores(opciones.familias), SIN_CLASIFICAR]),
    categoria: uno(params.get('categoria'), valores(opciones.categorias)),
    precio: uno(params.get('precio'), TRAMOS),
    disponibles: params.get('disponibles') === '1',
    destacados: params.get('destacados') === '1',
    favoritos: params.get('favoritos') === '1',
  };
}

// `actual` is the current query string: parameters that filters do not own are kept.
export function escribirEstado(e: EstadoFiltros, actual = ''): string {
  const params = new URLSearchParams(actual);
  for (const campo of Object.keys(ESTADO_INICIAL)) params.delete(campo);
  for (const [campo, valor] of Object.entries(e)) {
    if (valor === ESTADO_INICIAL[campo as keyof EstadoFiltros]) continue;
    params.set(campo, valor === true ? '1' : String(valor));
  }
  const texto = params.toString();
  return texto && `?${texto}`;
}

function enTramo(precios: number[], tramo: TramoPrecio): boolean {
  if (tramo === 'por-confirmar') return precios.length === 0;
  const [desde, hasta] = RANGOS[tramo];
  return precios.some((p) => p > desde && p <= hasta);
}

// Unpriced products go last in both directions.
function porPrecio(a: IndiceProducto, b: IndiceProducto, sentido: 1 | -1): number {
  if (!a.precios.length || !b.precios.length) {
    return Number(!a.precios.length) - Number(!b.precios.length);
  }
  return sentido * (Math.min(...a.precios) - Math.min(...b.precios));
}

const comparadores: Record<Orden, (a: IndiceProducto, b: IndiceProducto) => number> = {
  seleccion: () => 0,
  'precio-asc': (a, b) => porPrecio(a, b, 1),
  'precio-desc': (a, b) => porPrecio(a, b, -1),
  marca: (a, b) => a.nombreMarca.localeCompare(b.nombreMarca, 'es'),
};

export function filtrar(
  indice: IndiceProducto[],
  e: EstadoFiltros,
  favoritos?: ReadonlySet<string>,
): IndiceProducto[] {
  const palabras = normalizar(e.q).split(' ');
  const comparar = comparadores[e.orden];
  return indice
    .filter(
      (p) =>
        palabras.every((palabra) => p.texto.includes(palabra)) &&
        (e.genero === null || p.genero === e.genero) &&
        (e.marca === null || p.marca === e.marca) &&
        (e.familia === null || (p.familia ?? SIN_CLASIFICAR) === e.familia) &&
        (e.categoria === null || p.categoria === e.categoria) &&
        (e.precio === null || enTramo(p.precios, e.precio)) &&
        (!e.disponibles || p.disponible) &&
        (!e.destacados || p.destacado) &&
        (!e.favoritos || (favoritos?.has(p.slug) ?? false)),
    )
    .sort((a, b) => comparar(a, b) || a.orden - b.orden);
}

export function sinFamiliaOcultos(
  indice: IndiceProducto[],
  e: EstadoFiltros,
  favoritos?: ReadonlySet<string>,
): number {
  if (e.familia === null || e.familia === SIN_CLASIFICAR) return 0;
  return filtrar(indice, { ...e, familia: SIN_CLASIFICAR }, favoritos).length;
}
