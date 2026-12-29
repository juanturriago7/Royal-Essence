// Pure helpers: must not import astro:content (tests run them in plain Node).
import type { ProductoFuente, Variante } from './esquemas';
import { normalizar } from './normalizar';

export type DatosProducto = Omit<ProductoFuente, 'imagenes'>;
export type Estado = 'Disponible' | 'Agotado' | 'Disponibilidad por confirmar';

export interface MarcaCatalogo {
  nombre: string;
  slug: string;
  total: number;
}

export interface Miga {
  nombre: string;
  ruta: string; // like "/perfumes/"
}

const lista = new Intl.ListFormat('es-CO');

export function slugMarca(nombre: string): string {
  return normalizar(nombre).replaceAll(' ', '-');
}

export function textoTamanos(variantes: Variante[]): string {
  return lista.format(variantes.map((v) => `${v.ml} ml`));
}

export function altProducto(p: DatosProducto): string {
  return `${p.marca} ${p.nombre}, ${textoTamanos(p.variantes)}`;
}

export function altFoto(p: DatosProducto): string {
  return p.fotoPendiente ? `${altProducto(p)} (foto pendiente)` : altProducto(p);
}

// A repeated slug would silently replace a product; SKU and ref identify what is ordered.
export function exigirUnicos(ps: Pick<DatosProducto, 'slug' | 'variantes'>[]): void {
  const variantes = ps.flatMap((p) => p.variantes);
  const campos = {
    slug: ps.map((p) => p.slug),
    SKU: variantes.map((v) => v.sku),
    ref: variantes.map((v) => v.ref),
  };
  for (const [campo, valores] of Object.entries(campos)) {
    const repetido = valores.find((v, i) => valores.indexOf(v) !== i);
    if (repetido !== undefined) throw new Error(`productos.json: ${campo} repetido: ${repetido}`);
  }
}

export function estadoVariante(v: Variante): Estado {
  if (v.disponible === null) return 'Disponibilidad por confirmar';
  return v.disponible ? 'Disponible' : 'Agotado';
}

export function ordenar<T extends DatosProducto>(ps: T[]): T[] {
  return ps.toSorted(
    (a, b) => a.ordenEditorial - b.ordenEditorial || a.nombre.localeCompare(b.nombre, 'es'),
  );
}

export function destacados<T extends DatosProducto>(ps: T[], maximo: number): T[] {
  return ordenar(ps.filter((p) => p.destacado)).slice(0, maximo);
}

export function conNota<T extends DatosProducto>(
  ps: T[],
  momento: 'notasSalida' | 'notasCorazon' | 'notasFondo',
  nota: string,
): T[] {
  const buscada = normalizar(nota);
  return ps.filter((p) => p[momento].some((n) => normalizar(n) === buscada));
}

export function marcasDe(ps: DatosProducto[]): MarcaCatalogo[] {
  const porSlug = new Map<string, MarcaCatalogo>();
  for (const { marca } of ps) {
    const slug = slugMarca(marca);
    const actual = porSlug.get(slug);
    if (!actual) porSlug.set(slug, { nombre: marca, slug, total: 1 });
    else if (actual.nombre === marca) actual.total += 1;
    else throw new Error(`Las marcas "${actual.nombre}" y "${marca}" comparten el slug "${slug}"`);
  }
  return [...porSlug.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
