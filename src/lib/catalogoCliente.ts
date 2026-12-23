// Shape of /datos/catalogo.json. Types only: browser code imports this file.
import type { Promocion, Variante } from './esquemas';

export interface ProductoCliente {
  slug: string;
  marca: string;
  nombre: string;
  concentracion: string;
  familia: string | null;
  ocasiones: string[];
  destacado: boolean;
  alt: string;
  imagen: { src: string; ancho: number; alto: number };
  variantes: Variante[];
}

export interface CatalogoCliente {
  productos: ProductoCliente[];
  promociones: Promocion[];
}
