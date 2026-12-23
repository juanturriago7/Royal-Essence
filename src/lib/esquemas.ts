import { z } from 'astro/zod';
import { ID_GTM } from './medicion';

const texto = z.string().trim().min(1);
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const fecha = z.iso.date().nullable();

export const esquemaVariante = z.strictObject({
  sku: texto,
  ref: z.string().regex(/^RE-\d{3,}$/),
  ml: z.number().int().positive(),
  precio: z.number().int().positive().nullable(), // null = por confirmar
  disponible: z.boolean().nullable(), // null = por confirmar
});

export const esquemaProducto = <T extends z.ZodType>(imagen: T) =>
  z
    .strictObject({
      id: slug, // required by Astro's file() loader
      slug,
      marca: texto,
      nombre: texto,
      categoria: texto,
      genero: z.enum(['Hombre', 'Mujer', 'Unisex']),
      concentracion: texto,
      familia: texto.nullable(),
      descripcion: texto,
      notasSalida: z.array(texto),
      notasCorazon: z.array(texto),
      notasFondo: z.array(texto),
      ocasiones: z.array(texto),
      alias: z.array(texto),
      busqueda: texto.nullable(),
      imagenes: z.array(imagen).min(1),
      variantes: z.array(esquemaVariante).min(1),
      destacado: z.boolean(),
      ordenEditorial: z.number().int(),
      fotoPendiente: z.boolean(),
    })
    .refine((p) => p.id === p.slug, 'id y slug deben coincidir');

const basePromocion = {
  id: slug,
  muestra: z.boolean(),
  aprobada: z.boolean(),
  titulo: texto,
  texto,
  accion: texto,
  referencias: z.array(z.strictObject({ ref: texto, perfume: texto })).min(1),
  desde: fecha,
  hasta: fecha,
  cupos: z.number().int().positive().nullable(),
  limitePorBolsa: z.number().int().positive(),
  condiciones: texto.nullable(),
};
const porcentaje = z.number().positive().max(100);

const porTipo = z.discriminatedUnion('tipo', [
  z.strictObject({
    ...basePromocion,
    tipo: z.literal('comboFijo'),
    total: z.number().int().positive(),
  }),
  z.strictObject({
    ...basePromocion,
    tipo: z.literal('porcentajeMenor'),
    cantidad: z.number().int().min(2),
    distintas: z.boolean(),
    porcentaje,
  }),
  z.strictObject({ ...basePromocion, tipo: z.literal('porcentajeUnidad'), porcentaje }),
]);

export const esquemaPromocion = porTipo.superRefine((p, ctx) => {
  if (p.desde !== null && p.hasta !== null && p.desde > p.hasta) {
    ctx.addIssue({
      code: 'custom',
      path: ['hasta'],
      message: `${p.id}: "desde" es posterior a "hasta", la promoción nunca estaría vigente`,
    });
  }
  if (p.aprobada && p.muestra) {
    ctx.addIssue({
      code: 'custom',
      path: ['muestra'],
      message: `${p.id}: no se puede aprobar una promoción marcada como muestra, cambie "muestra" a false`,
    });
  }
  if (p.aprobada && p.cupos !== null) {
    ctx.addIssue({
      code: 'custom',
      path: ['cupos'],
      message: `${p.id}: una promoción aprobada no puede tener cupos, un sitio estático no puede contar usos`,
    });
  }
  if (p.tipo === 'porcentajeMenor' && p.distintas && p.limitePorBolsa > 1) {
    ctx.addIssue({
      code: 'custom',
      path: ['limitePorBolsa'],
      message: `${p.id}: con "distintas" el límite es 1, no se calcula la mejor agrupación de varias veces`,
    });
  }
});

export const esquemaMarca = z.strictObject({
  nombre: texto,
  descriptor: texto,
  pais: texto,
  idioma: z.literal('es-CO'),
  tituloPagina: texto,
  descripcion: texto,
});

export const esquemaTienda = z.strictObject({
  moneda: z.literal('COP'),
  protagonista: slug,
  anatomia: slug,
  whatsapp: z.strictObject({
    numero: z.string().regex(/^57\d{10}$/),
    saludo: texto,
    saludoConsulta: texto,
    saludoAgotado: texto,
    saludoAsesoria: texto,
    saludoBusqueda: texto,
    cierre: texto,
  }),
  contacto: z.strictObject({
    correo: z.email(),
    instagram: texto,
    tiktok: texto,
    atencion: texto,
    horario: texto.nullable(),
  }),
  direccion: z.strictObject({ calle: texto, ciudad: texto, pais: texto }),
  envios: z.strictObject({
    tarifas: z.array(z.strictObject({ ciudad: texto, costo: z.number().int().nonnegative() })),
  }),
  condiciones: z.strictObject({
    pagos: texto.nullable(),
    envios: texto.nullable(),
    cambios: texto.nullable(),
    garantia: texto.nullable(),
  }),
});

// Values may contain "\n" (line break) and *emphasis*.
// Every key the code reads is required.
export const esquemaContenido = z
  .object({
    'hero.lead': texto,
    'hero.cta1': texto,
    'hero.cta2': texto,
    'hero.cta3': texto,
    'catalogo.titulo': texto,
    'recomendador.titulo': texto,
    'recomendador.subtitulo': texto,
    'footer.titulo': texto,
    'ofertas.titulo': texto,
    'ofertas.subtitulo': texto,
    'anatomia.titulo': texto,
    'anatomia.tapa.nombre': texto,
    'anatomia.tapa.texto': texto,
    'anatomia.escudo.nombre': texto,
    'anatomia.escudo.texto': texto,
    'anatomia.frasco.nombre': texto,
    'anatomia.frasco.texto': texto,
    'notas.titulo': texto,
    'notas.salida.nombre': texto,
    'notas.salida.texto': texto,
    'notas.corazon.nombre': texto,
    'notas.corazon.texto': texto,
    'notas.fondo.nombre': texto,
    'notas.fondo.texto': texto,
    'nosotros.titulo': texto,
    'nosotros.texto': texto,
    'visita.titulo': texto,
    'visita.texto': texto,
    'asesoria.titulo': texto,
    'asesoria.texto': texto,
  })
  .catchall(texto);

export const esquemaPreguntas = z
  .array(z.strictObject({ pregunta: texto, respuesta: texto }))
  .min(1);

export const esquemaMedicion = z.strictObject({
  gtmId: z.string().regex(ID_GTM).nullable(),
});

// The legal pages stop being drafts only with every field and policy they show.
export const crearEsquemaLegal = (condiciones: Tienda['condiciones']) =>
  z
    .strictObject({
      aprobado: z.boolean(),
      razonSocial: texto.nullable(),
      nit: texto.nullable(),
      correo: z.email().nullable(),
      telefono: texto.nullable(),
      direccion: texto.nullable(),
      actualizado: fecha,
      finalidades: texto.nullable(),
      derechos: texto.nullable(),
      leyAplicable: texto.nullable(),
    })
    .superRefine((legal, ctx) => {
      if (!legal.aprobado) return;
      const exigidos = [
        ...Object.entries(legal),
        ...Object.entries(condiciones).map(([k, v]) => [`condiciones.${k}`, v] as const),
      ] as const;
      for (const [campo, valor] of exigidos) {
        if (valor !== null) continue;
        ctx.addIssue({
          code: 'custom',
          message: `legal.json: no se puede aprobar sin ${campo}`,
        });
      }
    });

const recorte = z.strictObject({
  tono: z.string().regex(/^#[0-9A-F]{6}$/i),
  recorte: texto, // file name inside src/assets/recortes/
  ancho: z.number().int().positive(),
  alto: z.number().int().positive(),
});

export const crearEsquemaCarrusel = (slugs: ReadonlySet<string>) => {
  const enCatalogo = slug.refine((s) => slugs.has(s), 'El carrusel cita un producto inexistente');
  return z
    .strictObject({
      portada: enCatalogo,
      productos: z.record(enCatalogo, recorte),
      ofertas: z.record(enCatalogo, recorte),
    })
    .refine((c) => c.portada in c.productos, {
      path: ['portada'],
      message: 'La portada del carrusel no está entre sus productos',
    });
};

export type Variante = z.infer<typeof esquemaVariante>;
export type ProductoFuente = z.infer<ReturnType<typeof esquemaProducto<z.ZodString>>>;
export type Marca = z.infer<typeof esquemaMarca>;
export type Tienda = z.infer<typeof esquemaTienda>;
export type Promocion = z.infer<typeof esquemaPromocion>;
