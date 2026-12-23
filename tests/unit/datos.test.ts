import { existsSync } from 'node:fs';
import { z } from 'astro/zod';
import { describe, expect, it } from 'vitest';
import contenidoJson from '../../src/config/contenido.json';
import preguntasJson from '../../src/config/preguntas.json';
import productosJson from '../../src/content/productos.json';
import promocionesJson from '../../src/content/promociones.json';
import { carrusel, preguntas, tienda } from '../../src/lib/config';
import {
  crearEsquemaCarrusel,
  crearEsquemaLegal,
  esquemaContenido,
  esquemaMedicion,
  esquemaPreguntas,
  esquemaProducto,
  esquemaPromocion,
} from '../../src/lib/esquemas';
import { exigirUnicos } from '../../src/lib/productos';

const productos = z.array(esquemaProducto(z.string())).parse(productosJson);
const variantes = productos.flatMap((p) => p.variantes);
const repetidos = (v: string[]) => v.filter((x, i) => v.indexOf(x) !== i);

describe('catálogo', () => {
  it('has unique slugs, SKUs and references', () => {
    expect(repetidos(productos.map((p) => p.slug))).toEqual([]);
    expect(repetidos(variantes.map((v) => v.sku))).toEqual([]);
    expect(repetidos(variantes.map((v) => v.ref))).toEqual([]);
  });
  it.each(['slug', 'SKU', 'ref'])('rejects a repeated %s, naming it', (campo) => {
    const [a, b] = structuredClone(productos.slice(0, 2));
    if (campo === 'slug') b!.slug = a!.slug;
    if (campo === 'SKU') b!.variantes[0]!.sku = a!.variantes[0]!.sku;
    if (campo === 'ref') b!.variantes[0]!.ref = a!.variantes[0]!.ref;
    const valor = { slug: a!.slug, SKU: a!.variantes[0]!.sku, ref: a!.variantes[0]!.ref }[campo];
    expect(() => exigirUnicos([a!, b!])).toThrow(`${campo} repetido: ${valor}`);
  });
  it('has every photo on disk', () => {
    const rutas = productos.flatMap((p) => p.imagenes).map((r) => r.replace('../', 'src/'));
    expect(rutas.filter((r) => !existsSync(r))).toEqual([]);
  });
});

describe('configuración', () => {
  it('has valid promotions that cite existing references', () => {
    const refs = new Set(variantes.map((v) => v.ref));
    const promos = z.array(esquemaPromocion).parse(promocionesJson);
    expect(promos.flatMap((p) => p.referencias).filter((r) => !refs.has(r.ref))).toEqual([]);
  });
  // Whatever the client has set in the file, each case starts from the same flags.
  const neutra = {
    muestra: false,
    aprobada: false,
    cupos: null,
    desde: null,
    hasta: null,
    limitePorBolsa: 1,
  };
  const rechazo = (id: string, cambios: object) => {
    const promo = { ...promocionesJson.find((p) => p.id === id)!, ...neutra, ...cambios };
    return esquemaPromocion.safeParse(promo).error?.issues.map((i) => i.message);
  };
  it('rejects an approved promotion with a limited number of uses, saying why', () => {
    expect(rechazo('dia-noche', { aprobada: true, cupos: 10 })).toEqual([
      expect.stringContaining('un sitio estático no puede contar usos'),
    ]);
    expect(rechazo('dia-noche', { cupos: 10 })).toBeUndefined();
    expect(rechazo('dia-noche', { aprobada: true })).toBeUndefined();
  });
  it('rejects an approved promotion still marked as a sample, saying why', () => {
    expect(rechazo('dia-noche', { aprobada: true, muestra: true })).toEqual([
      expect.stringContaining('muestra'),
    ]);
    expect(rechazo('dia-noche', { muestra: true })).toBeUndefined();
  });
  it('rejects repeating a group of different perfumes, saying why', () => {
    expect(rechazo('arma-duo', { limitePorBolsa: 2, distintas: true })).toEqual([
      expect.stringContaining('no se calcula la mejor agrupación'),
    ]);
    expect(rechazo('arma-duo', { limitePorBolsa: 2, distintas: false })).toBeUndefined();
  });
  it('rejects a promotion that ends before it starts, saying why', () => {
    expect(rechazo('dia-noche', { desde: '2026-12-24', hasta: '2026-12-23' })).toEqual([
      expect.stringContaining('"desde" es posterior a "hasta"'),
    ]);
    expect(rechazo('dia-noche', { desde: '2026-12-23', hasta: '2026-12-23' })).toBeUndefined();
    expect(rechazo('dia-noche', { desde: '2026-12-23', hasta: null })).toBeUndefined();
  });
  it('has every carousel cut-out on disk', () => {
    const piezas = [...Object.values(carrusel.productos), ...Object.values(carrusel.ofertas)];
    expect(piezas.filter((p) => !existsSync(`src/assets/recortes/${p.recorte}`))).toEqual([]);
  });
  it('rejects a carousel slug that is not in the catalog', () => {
    expect(crearEsquemaCarrusel(new Set(['otro'])).safeParse(carrusel).success).toBe(false);
  });
  it('rejects a cover that is not one of the carousel products, saying why', () => {
    const slugs = new Set(productos.map((p) => p.slug));
    const portada = productos.find((p) => !(p.slug in carrusel.productos))!.slug;
    const mal = crearEsquemaCarrusel(slugs).safeParse({ ...carrusel, portada });
    expect(mal.error?.issues.map((i) => i.message)).toEqual([expect.stringContaining('portada')]);
  });
  it.each([
    'hero.lead',
    'hero.cta1',
    'hero.cta2',
    'hero.cta3',
    'catalogo.titulo',
    'recomendador.titulo',
    'recomendador.subtitulo',
    'footer.titulo',
    'ofertas.titulo',
    'nosotros.texto',
    'visita.titulo',
    'asesoria.texto',
    'notas.salida.nombre',
    'anatomia.tapa.nombre',
    'anatomia.frasco.texto',
  ])('rejects content without the text %s', (clave) => {
    const sin = Object.fromEntries(Object.entries(contenidoJson).filter(([k]) => k !== clave));
    expect(esquemaContenido.safeParse(sin).error?.issues[0]?.path).toEqual([clave]);
  });
  it('has valid questions, none without an answer', () => {
    expect(esquemaPreguntas.parse(preguntasJson).length).toBeGreaterThan(0);
    const vacia = [{ pregunta: '¿Algo?', respuesta: ' ' }];
    expect(esquemaPreguntas.safeParse(vacia).success).toBe(false);
    expect(preguntas.map((q) => q.respuesta).join(' ')).not.toContain('{');
    expect(preguntas.some((q) => q.respuesta.includes(tienda.direccion.calle))).toBe(true);
  });
  it('keeps unknown policies empty', () => {
    expect(tienda.whatsapp.numero).toMatch(/^57/);
    expect(Object.values(tienda.condiciones)).not.toContain('');
  });
});

describe('legales y medición', () => {
  const completo = {
    aprobado: true,
    razonSocial: 'X',
    nit: 'X',
    correo: 'x@ejemplo.test',
    telefono: 'X',
    direccion: 'X',
    actualizado: '2026-12-23',
    finalidades: 'X',
    derechos: 'X',
    leyAplicable: 'X',
  };
  const politicas = { pagos: 'X', envios: 'X', cambios: 'X', garantia: 'X' };
  const fallos = (legal: object, condiciones = politicas) =>
    crearEsquemaLegal(condiciones)
      .safeParse(legal)
      .error?.issues.map((i) => i.message);

  it('accepts a draft with nothing filled in', () => {
    const vacio = Object.fromEntries(Object.keys(completo).map((k) => [k, null]));
    expect(fallos({ ...vacio, aprobado: false })).toBeUndefined();
    expect(fallos(completo)).toBeUndefined();
  });
  it.each(Object.keys(completo).filter((k) => k !== 'aprobado'))(
    'rejects approval without %s, naming it',
    (campo) => {
      expect(fallos({ ...completo, [campo]: null })).toEqual([expect.stringContaining(campo)]);
    },
  );
  it.each(['envios', 'cambios', 'pagos', 'garantia'] as const)(
    'rejects approval without condiciones.%s, naming it',
    (campo) => {
      expect(fallos(completo, { ...politicas, [campo]: null })).toEqual([
        expect.stringContaining(`condiciones.${campo}`),
      ]);
    },
  );
  it('accepts only a GTM container ID or nothing', () => {
    for (const gtmId of [null, 'GTM-AB12CD3']) {
      expect(esquemaMedicion.safeParse({ gtmId }).success, String(gtmId)).toBe(true);
    }
    for (const gtmId of ['', 'GTM-', 'gtm-abc', 'G-ABC123', 'GTM-AB"><script>']) {
      expect(esquemaMedicion.safeParse({ gtmId }).success, gtmId).toBe(false);
    }
  });
});
