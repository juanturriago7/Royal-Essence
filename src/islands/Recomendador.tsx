import { useStore } from '@nanostores/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { SIN_CLASIFICAR } from '../lib/filtros';
import { formatearPrecio } from '../lib/precios';
import {
  FAMILIAS,
  OCASIONES,
  recomendar,
  TOPES,
  type Recomendacion,
  type Respuestas,
} from '../lib/recomendador';
import { enlaceWhatsapp } from '../lib/whatsapp';
import { $catalogo, cargarCatalogo } from '../stores/catalogo';
import './Recomendador.css';

interface Props {
  numero: string;
  saludoAsesoria: string;
}

interface Eleccion {
  valor: string | number | null; // null = no preference
  nombre: string;
  detalle?: string;
}

const PREGUNTAS: { titulo: string; opciones: Eleccion[] }[] = [
  {
    titulo: '¿Qué aromas te gustan más?',
    opciones: [
      ...FAMILIAS.map(({ valor, detalle }) => ({ valor, nombre: valor, detalle })),
      { valor: null, nombre: 'Sorpréndeme', detalle: 'Estoy abierto a probar.' },
    ],
  },
  {
    titulo: '¿Cuándo lo vas a usar?',
    opciones: [
      ...OCASIONES.map(({ valor, detalle }) => ({ valor, nombre: valor, detalle })),
      { valor: null, nombre: 'Para todo', detalle: 'Un perfume versátil.' },
    ],
  },
  {
    titulo: '¿Cuánto quieres invertir?',
    opciones: [
      ...TOPES.map((valor) => ({ valor, nombre: `Hasta ${formatearPrecio(valor)}` })),
      { valor: null, nombre: 'Sin límite' },
    ],
  },
];

export default function Recomendador({ numero, saludoAsesoria }: Props) {
  // undefined = not answered yet
  const [elegidas, setElegidas] = useState<Eleccion['valor'][]>([]);
  const [paso, setPaso] = useState(0);
  const [listo, setListo] = useState(false);
  const catalogo = useStore($catalogo);
  const titulo = useRef<HTMLHeadingElement>(null);
  const enfocar = useRef(false);

  const pregunta = PREGUNTAS[paso];

  useEffect(() => setListo(true), []);
  useEffect(() => {
    if (enfocar.current) titulo.current?.focus();
    enfocar.current = false;
  }, [paso]);

  function ir(nuevo: number) {
    enfocar.current = true;
    setPaso(nuevo);
  }

  function responder(valor: Eleccion['valor']) {
    const nuevas = [...elegidas];
    nuevas[paso] = valor;
    setElegidas(nuevas);
    // Requested in the click, not in an effect: the results never render a stale error
    // that a late request then replaces.
    void cargarCatalogo();
    ir(paso + 1);
  }

  const volver = paso > 0 && (
    <button type="button" class="Recomendador-enlace" onClick={() => ir(paso - 1)}>
      Volver a la pregunta anterior
    </button>
  );

  return (
    <div class="Recomendador">
      <p class="etiqueta Recomendador-paso">
        {pregunta ? `Pregunta ${paso + 1} de ${PREGUNTAS.length}` : 'Tu selección'}
      </p>
      {pregunta ? (
        <>
          <h2 id="Recomendador-titulo" ref={titulo} tabIndex={-1}>
            {pregunta.titulo}
          </h2>
          <div class="Recomendador-opciones" role="group" aria-labelledby="Recomendador-titulo">
            {pregunta.opciones.map((o) => (
              <button
                key={`${paso}-${o.nombre}`}
                type="button"
                class="Recomendador-opcion"
                aria-pressed={elegidas[paso] === o.valor}
                disabled={!listo}
                onClick={() => responder(o.valor)}
              >
                <span class="Recomendador-nombre">{o.nombre}</span>
                {o.detalle && <span class="Recomendador-detalle">{o.detalle}</span>}
              </button>
            ))}
          </div>
          {volver}
        </>
      ) : (
        resultado()
      )}
    </div>
  );

  function resultado() {
    const respuestas: Respuestas = {
      familia: elegidas[0] as string | null,
      ocasion: elegidas[1] as string | null,
      tope: elegidas[2] as number | null,
    };
    const resumen = PREGUNTAS.map(
      (p, i) => p.opciones.find((o) => o.valor === elegidas[i])?.nombre,
    ).join(' · ');
    const datos =
      catalogo.estado === 'listo' ? recomendar(catalogo.datos.productos, respuestas) : null;
    const n = datos?.opciones.length;
    const encabezado =
      catalogo.estado === 'error'
        ? 'No pudimos cargar el catálogo'
        : n === undefined
          ? 'Buscando tus perfumes…'
          : n === 0
            ? 'No encontramos un perfume con esas respuestas.'
            : n === 1
              ? 'Este perfume va contigo.'
              : `Estos ${n} perfumes van contigo.`;

    return (
      <>
        <h2 ref={titulo} tabIndex={-1}>
          {encabezado}
        </h2>
        <p class="Recomendador-detalle">{resumen}</p>
        {catalogo.estado === 'error' && (
          <button
            type="button"
            class="boton"
            onClick={() => {
              titulo.current?.focus();
              void cargarCatalogo();
            }}
          >
            Reintentar
          </button>
        )}
        {datos && datos.opciones.length > 0 && (
          <ul class="Recomendador-resultados" role="list">
            {datos.opciones.map((o) => (
              <li key={o.producto.slug}>
                <Tarjeta {...o} />
              </li>
            ))}
          </ul>
        )}
        {datos && datos.sinClasificar > 0 && (
          <p class="Recomendador-aviso">
            {datos.sinClasificar === 1
              ? '1 perfume aún no tiene familia olfativa registrada y no entra en esta recomendación'
              : `${datos.sinClasificar} perfumes aún no tienen familia olfativa registrada y no entran en esta recomendación`}
            <a class="Recomendador-enlace" href={`/perfumes/?familia=${SIN_CLASIFICAR}`}>
              {datos.sinClasificar === 1 ? 'Verlo' : 'Verlos'}
            </a>
          </p>
        )}
        <div class="Recomendador-acciones">
          <button
            type="button"
            class="boton boton--borde"
            onClick={() => {
              setElegidas([]);
              ir(0);
            }}
          >
            Empezar de nuevo
          </button>
          <a
            class="boton boton--borde"
            href={enlaceWhatsapp(numero, saludoAsesoria)}
            target="_blank"
            rel="noopener"
          >
            Hablar con un asesor
          </a>
          {volver}
        </div>
      </>
    );
  }
}

// Mirrors TarjetaProducto.astro, which only renders at build time.
function Tarjeta({ producto, variante, motivo }: Recomendacion) {
  return (
    <article class="Recomendador-resultado" data-resultado={producto.slug}>
      <div class="Recomendador-foto">
        <img
          src={producto.imagen.src}
          width={producto.imagen.ancho}
          height={producto.imagen.alto}
          alt={producto.alt}
        />
        {variante.disponible === null && (
          <p class="Recomendador-estado">Disponibilidad por confirmar</p>
        )}
      </div>
      <div class="Recomendador-datos">
        <p class="etiqueta">{producto.marca}</p>
        <h3>
          <a href={`/perfumes/${producto.slug}/`}>{producto.nombre}</a>
        </h3>
        <p class="Recomendador-detalle">
          {[producto.concentracion, producto.familia].filter(Boolean).join(' · ')}
        </p>
        <p class="Recomendador-ml">{variante.ml} ml</p>
        <p class="Recomendador-precio">{formatearPrecio(variante.precio!)}</p>
        <button
          type="button"
          class="boton boton--borde Recomendador-agregar"
          data-agregar={variante.sku}
          aria-label={`Agregar ${producto.nombre} a la bolsa`}
        >
          Agregar <span aria-hidden="true">+</span>
        </button>
        <p class="etiqueta Recomendador-porque">Por qué encaja</p>
        <p class="Recomendador-detalle">{motivo}</p>
      </div>
    </article>
  );
}
