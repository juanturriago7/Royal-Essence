// Catalog as the tests see it: read from the source file, never hardcoded.
import { readFileSync } from 'node:fs';
import type { ProductoFuente } from '../../src/lib/esquemas';

export const productos = JSON.parse(
  readFileSync('src/content/productos.json', 'utf8'),
) as ProductoFuente[];

export const conPrecio = productos.find((p) => p.variantes.some((v) => v.precio !== null));
export const sinPrecio = productos.find((p) => p.variantes.every((v) => v.precio === null));
