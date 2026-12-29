import { describe, expect, it } from 'vitest';
import { crearReporte, normalizarCarrusel, normalizarProducto } from '../../scripts/lib/normalizar';

const crudo = {
  id: 'casa-prueba',
  slug: 'casa-prueba',
  marca: 'Casa',
  nombre: 'Prueba',
  categoria: 'Árabes',
  genero: 'Unisex',
  concentracion: 'Eau de Parfum',
  familia: '',
  descripcion: 'Texto de prueba.',
  notasSalida: [],
  notasCorazon: [],
  notasFondo: [],
  ocasiones: [],
  alias: [],
  busqueda: '',
  imagenes: ['img/products/casa-prueba.webp'],
  miniatura: 'img/products/m/casa-prueba.webp',
  variantes: [
    {
      sku: 'CASA-PRUEBA-100',
      ref: 'RE-900',
      ml: 100,
      precio: null,
      stock: null,
      disponible: false,
    },
  ],
  destacado: false,
  ordenEditorial: 1,
};

describe('normalizarProducto', () => {
  it('turns empty text into null and drops derived fields', () => {
    const p = normalizarProducto(crudo);
    expect(p.familia).toBeNull();
    expect(p.busqueda).toBeNull();
    expect(p.fotoPendiente).toBe(false);
    expect(p.imagenes).toEqual(['../assets/productos/casa-prueba.webp']);
    expect(p).not.toHaveProperty('miniatura');
    expect(p.variantes[0]).toEqual({
      sku: 'CASA-PRUEBA-100',
      ref: 'RE-900',
      ml: 100,
      precio: null,
      disponible: false,
    });
  });
  it('rejects unusable data instead of guessing', () => {
    expect(() => normalizarProducto({ ...crudo, nombre: '' })).toThrow();
    expect(() => normalizarProducto({ ...crudo, genero: 'Otro' })).toThrow();
  });
});

describe('normalizarCarrusel', () => {
  it('leaves out the editorial pieces', () => {
    const pieza = {
      tono: '#8A6A3C',
      recorte: 'img/products/recortes/casa-prueba.webp',
      ancho: 1,
      alto: 2,
    };
    const c = normalizarCarrusel(
      {
        portada: 'casa-prueba',
        vinculos: {},
        productos: { 'casa-prueba': pieza },
        ofertas: {},
        editorial: { ajeno: pieza },
      },
      new Set(['casa-prueba']),
    );
    expect(c.productos['casa-prueba']?.recorte).toBe('casa-prueba.webp');
    expect(JSON.stringify(c)).not.toContain('ajeno');
  });
});

describe('crearReporte', () => {
  it('lists every kind of missing data', () => {
    const r = crearReporte([normalizarProducto({ ...crudo, fotoPendiente: true })]);
    expect(r).toContain('## Sin familia olfativa ni ocasión (1)');
    expect(r).toContain('## Sin notas olfativas (1)');
    expect(r).toContain('## Variantes sin precio (1)');
    expect(r).toContain('## Variantes no disponibles (1)');
    expect(r).toContain('## Foto pendiente (1)');
    expect(r).toContain('RE-900');
  });
});
