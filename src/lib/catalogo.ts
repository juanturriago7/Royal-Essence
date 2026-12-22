import { getCollection, type CollectionEntry } from 'astro:content';
import { ordenar } from './productos';

export type Producto = CollectionEntry<'productos'>['data'];

export async function obtenerProductos(): Promise<Producto[]> {
  return ordenar((await getCollection('productos')).map((e) => e.data));
}
