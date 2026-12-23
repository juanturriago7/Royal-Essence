import { describe, expect, it } from 'vitest';
import type { Variante } from '../../src/lib/esquemas';
import {
  crearIndice,
  escribirEstado,
  ESTADO_INICIAL,
  filtrar,
  leerEstado,
  opcionesDe,
  SIN_CLASIFICAR,
  sinFamiliaOcultos,
  type EstadoFiltros,
} from '../../src/lib/filtros';
import { normalizar } from '../../src/lib/normalizar';
import type { DatosProducto } from '../../src/lib/productos';

const v = (cambios: Partial<Variante> = {}): Variante => ({
  sku: 'X-100',
  ref: 'RE-900',
  ml: 100,
  precio: 170000,
  disponible: true,
  ...cambios,
});
const p = (slug: string, cambios: Partial<DatosProducto> = {}): DatosProducto => ({
  id: slug,
  slug,
  marca: 'Casa',
  nombre: slug,
  categoria: 'Árabes',
  genero: 'Unisex',
  concentracion: 'Eau de Parfum',
  familia: null,
  descripcion: 'Texto.',
  notasSalida: [],
  notasCorazon: [],
  notasFondo: [],
  ocasiones: [],
  alias: [],
  busqueda: null,
  variantes: [v()],
  destacado: false,
  ordenEditorial: 1,
  fotoPendiente: false,
  ...cambios,
});
const precio = (n: number | null) => [v({ precio: n })];
const estado = (cambios: Partial<EstadoFiltros> = {}): EstadoFiltros => ({
  ...ESTADO_INICIAL,
  ...cambios,
});
const buscar = (ps: DatosProducto[], cambios: Partial<EstadoFiltros> = {}) =>
  filtrar(crearIndice(ps), estado(cambios)).map((x) => x.slug);

describe('normalizar', () => {
  it('drops accents, case and punctuation', () => {
    expect(normalizar("Bade'e Al Óud")).toBe('bade e al oud');
    expect(normalizar('  --  ')).toBe('');
  });
});

describe('búsqueda', () => {
  const badee = p('badee', { nombre: "Bade'e Al Oud", busqueda: "bade e bade'e badee" });

  it('matches every spelling listed in busqueda', () => {
    for (const q of ['bade e', 'BADEE'])
      expect(buscar([badee, p('otro')], { q })).toEqual(['badee']);
  });
  it('matches words in any order across brand, name, alias and busqueda', () => {
    const oud = p('oud', { marca: 'Lattafa', nombre: 'Oud Mood' });
    expect(buscar([oud, p('otro')], { q: 'oud lattafa' })).toEqual(['oud']);
    expect(buscar([oud], { q: 'oud armaf' })).toEqual([]);
  });
  it('matches aliases written as slugs', () => {
    const rome = p('rome', { alias: ['bharara-rome-pour-homme'] });
    expect(buscar([rome, p('otro')], { q: 'bharara rome' })).toEqual(['rome']);
  });
});

describe('estado en la URL', () => {
  const opciones = opcionesDe([
    p('a', { marca: 'Zeta', familia: 'Ámbar' }),
    p('b', { marca: 'Maison Alhambra' }),
  ]);

  it('lists options by name', () => {
    expect(opciones).toEqual({
      marcas: [
        { valor: 'maison-alhambra', nombre: 'Maison Alhambra' },
        { valor: 'zeta', nombre: 'Zeta' },
      ],
      familias: [{ valor: 'ambar', nombre: 'Ámbar' }],
      categorias: [{ valor: 'arabes', nombre: 'Árabes' }],
    });
  });
  it('survives a round trip', () => {
    const e: EstadoFiltros = {
      q: 'oud & rosa ',
      orden: 'precio-desc',
      genero: 'Mujer',
      marca: 'zeta',
      familia: 'ambar',
      categoria: 'arabes',
      precio: '180-200',
      disponibles: true,
      destacados: true,
      favoritos: true,
    };
    expect(leerEstado(new URLSearchParams(escribirEstado(e)), opciones)).toEqual(e);
    const sin = estado({ familia: SIN_CLASIFICAR });
    expect(leerEstado(new URLSearchParams(escribirEstado(sin)), opciones)).toEqual(sin);
  });
  it('omits defaults', () => {
    expect(escribirEstado(ESTADO_INICIAL)).toBe('');
    expect(escribirEstado(estado({ genero: 'Mujer', disponibles: true }))).toBe(
      '?genero=Mujer&disponibles=1',
    );
  });
  it('keeps the parameters that filters do not own', () => {
    const actual = '?utm_source=ig&genero=Hombre&q=viejo&gclid=1&fbclid=2';
    expect(escribirEstado(estado({ genero: 'Mujer' }), actual)).toBe(
      '?utm_source=ig&gclid=1&fbclid=2&genero=Mujer',
    );
    expect(escribirEstado(ESTADO_INICIAL, actual)).toBe('?utm_source=ig&gclid=1&fbclid=2');
  });
  it('ignores unknown values', () => {
    const params = new URLSearchParams(
      'genero=X&marca=no-existe&familia=x&categoria=x&precio=1&orden=z&disponibles=2&destacados=si',
    );
    expect(leerEstado(params, opciones)).toEqual(ESTADO_INICIAL);
  });
});

describe('filtrar', () => {
  it('splits price ranges at their upper limits', () => {
    const ps = [180000, 180001, 200000, 230000, 230001].map((n) =>
      p(`p${n}`, { variantes: precio(n) }),
    );
    expect(buscar(ps, { precio: 'hasta-180' })).toEqual(['p180000']);
    expect(buscar(ps, { precio: '180-200' })).toEqual(['p180001', 'p200000']);
    expect(buscar(ps, { precio: '200-230' })).toEqual(['p230000']);
    expect(buscar(ps, { precio: 'mas-230' })).toEqual(['p230001']);
  });
  it('matches a product in the range of any of its prices', () => {
    const dos = [p('dos', { variantes: [v({ precio: 195000 }), v({ precio: 254000 })] })];
    expect(buscar(dos, { precio: '180-200' })).toEqual(['dos']);
    expect(buscar(dos, { precio: 'mas-230' })).toEqual(['dos']);
    expect(buscar(dos, { precio: '200-230' })).toEqual([]);
  });
  const lista = [
    p('sin', { variantes: precio(null), ordenEditorial: 1 }),
    p('caro', { variantes: precio(300000), ordenEditorial: 2 }),
    p('barato', {
      variantes: [v({ precio: 400000 }), v({ precio: 100000 })],
      ordenEditorial: 3,
    }),
    p('caro2', { variantes: precio(300000), ordenEditorial: 4 }),
  ];
  it('puts unpriced products only under por-confirmar', () => {
    expect(buscar(lista, { precio: 'por-confirmar' })).toEqual(['sin']);
    for (const tramo of ['hasta-180', '180-200', '200-230', 'mas-230'] as const) {
      expect(buscar(lista, { precio: tramo })).not.toContain('sin');
    }
  });
  it('sorts by lowest price, ties by editorial order, unpriced last', () => {
    expect(buscar(lista, { orden: 'precio-asc' })).toEqual(['barato', 'caro', 'caro2', 'sin']);
    expect(buscar(lista, { orden: 'precio-desc' })).toEqual(['caro', 'caro2', 'barato', 'sin']);
  });
  it('sorts by brand, ties by editorial order', () => {
    const ps = [p('z', { marca: 'Zeta' }), p('a1'), p('a2')];
    expect(buscar(ps, { orden: 'marca' })).toEqual(['a1', 'a2', 'z']);
  });
  it('filters by gender, brand, category, availability and featured', () => {
    const ps = [
      p('a', { genero: 'Mujer', marca: 'Alfa', categoria: 'Nicho', destacado: true }),
      p('b', { variantes: [v({ disponible: false }), v({ disponible: null })] }),
    ];
    expect(buscar(ps, { genero: 'Mujer' })).toEqual(['a']);
    expect(buscar(ps, { marca: 'alfa' })).toEqual(['a']);
    expect(buscar(ps, { categoria: 'nicho' })).toEqual(['a']);
    expect(buscar(ps, { destacados: true })).toEqual(['a']);
    expect(buscar(ps, { disponibles: true })).toEqual(['a']);
  });
  const familias = [
    p('ambar', { familia: 'Ámbar', genero: 'Mujer' }),
    p('frutal', { familia: 'Frutal', genero: 'Mujer' }),
    p('nula', { genero: 'Mujer' }),
    p('nula2', { genero: 'Hombre' }),
  ];
  it('selects family-less products with sin-clasificar', () => {
    expect(buscar(familias, { familia: SIN_CLASIFICAR })).toEqual(['nula', 'nula2']);
    expect(buscar(familias, { familia: 'ambar' })).toEqual(['ambar']);
  });
  it('counts the family-less products a family filter hides', () => {
    const indice = crearIndice(familias);
    expect(sinFamiliaOcultos(indice, estado({ familia: 'ambar' }))).toBe(2);
    expect(sinFamiliaOcultos(indice, estado({ familia: 'ambar', genero: 'Mujer' }))).toBe(1);
    expect(sinFamiliaOcultos(indice, ESTADO_INICIAL)).toBe(0);
    expect(sinFamiliaOcultos(indice, estado({ familia: SIN_CLASIFICAR }))).toBe(0);
  });
  it('does not mutate its input', () => {
    const indice = crearIndice(lista);
    const copia = structuredClone(indice);
    filtrar(indice, estado({ orden: 'precio-asc' }));
    expect(indice).toEqual(copia);
  });
});

describe('favoritos', () => {
  const ps = [p('a'), p('b', { familia: 'Ámbar' }), p('c')];
  const opciones = opcionesDe(ps);

  it('survives a URL round trip', () => {
    const e = estado({ favoritos: true });
    expect(escribirEstado(e)).toBe('?favoritos=1');
    expect(leerEstado(new URLSearchParams('favoritos=1'), opciones)).toEqual(e);
    expect(leerEstado(new URLSearchParams('favoritos=si'), opciones)).toEqual(ESTADO_INICIAL);
  });
  it('keeps only the favorites, and none without any', () => {
    const indice = crearIndice(ps);
    const filtrados = (favoritos?: Set<string>) =>
      filtrar(indice, estado({ favoritos: true }), favoritos).map((x) => x.slug);
    expect(filtrados(new Set(['c', 'a', 'no-existe']))).toEqual(['a', 'c']);
    expect(filtrados(new Set())).toEqual([]);
    expect(filtrados()).toEqual([]);
  });
  it('counts hidden family-less products among the favorites only', () => {
    const e = estado({ favoritos: true, familia: 'ambar' });
    expect(sinFamiliaOcultos(crearIndice(ps), e, new Set(['a', 'b']))).toBe(1);
  });
});
