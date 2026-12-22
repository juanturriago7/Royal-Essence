import { file } from 'astro/loaders';
import { defineCollection } from 'astro:content';
import { esquemaProducto, esquemaPromocion } from './lib/esquemas';

export const collections = {
  productos: defineCollection({
    loader: file('src/content/productos.json'),
    schema: ({ image }) => esquemaProducto(image()), // paths are relative to the JSON file
  }),
  promociones: defineCollection({
    loader: file('src/content/promociones.json'),
    schema: esquemaPromocion,
  }),
};
