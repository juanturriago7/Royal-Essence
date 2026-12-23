import { useStore } from '@nanostores/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { resolverBolsa, subtotal, unidades, type Linea } from '../lib/bolsa';
import { costoEnvio, limpiarCiudad } from '../lib/envio';
import { articulo, medir } from '../lib/medicion';
import { formatearPrecio } from '../lib/precios';
import { fechaBogota, mejorDescuento } from '../lib/promociones';
import { enlaceWhatsapp, mensajePedido } from '../lib/whatsapp';
import { $aviso, $bolsa, $bolsaAbierta, cambiarCantidad, vaciar } from '../stores/bolsa';
import { $catalogo, cargarCatalogo } from '../stores/catalogo';
import { $ciudad } from '../stores/envio';
import './Bolsa.css';

interface Props {
  numero: string;
  saludo: string;
  cierre: string;
  marca: string;
  ciudadPrincipal: string;
  tarifas: { ciudad: string; costo: number }[];
}

// Server values: storage is only read after hydration.
const sinBolsa = () => ({});
const sinCiudad = () => '';
const sinAviso = () => null;

const ENFOCABLES = 'button:not([disabled]), a[href], input:not([disabled])';

export default function Bolsa(props: Props) {
  const bolsa = useStore($bolsa, { ssr: sinBolsa });
  const abierta = useStore($bolsaAbierta);
  const aviso = useStore($aviso, { ssr: sinAviso });
  const catalogo = useStore($catalogo);
  const ciudad = useStore($ciudad, { ssr: sinCiudad });
  const [eleccion, setEleccion] = useState<'principal' | 'otra' | null>(null);
  const [faltaCiudad, setFaltaCiudad] = useState(false);
  const [quitados, setQuitados] = useState(false);
  const [avisoEnfocado, setAvisoEnfocado] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);

  const total = unidades(bolsa);
  const hayItems = total > 0;
  const datos = catalogo.estado === 'listo' ? catalogo.datos : null;
  const lineas = datos ? resolverBolsa(bolsa, datos.productos).lineas : [];

  useEffect(() => {
    if (abierta || hayItems) void cargarCatalogo();
  }, [abierta, hayItems]);

  // What can no longer be ordered leaves the bag, and the visitor is told.
  useEffect(() => {
    if (!datos) return;
    const actual = $bolsa.get();
    const { descartados } = resolverBolsa(actual, datos.productos);
    if (descartados.length === 0) return;
    $bolsa.set(
      Object.fromEntries(Object.entries(actual).filter(([sku]) => !descartados.includes(sku))),
    );
    setQuitados(true);
  }, [datos, bolsa]);

  useEffect(() => {
    const d = dialogo.current!;
    if (abierta && !d.open) {
      $aviso.set(null);
      d.showModal();
    } else if (!abierta && d.open) d.close();
  }, [abierta]);

  useEffect(() => {
    if (!aviso) setAvisoEnfocado(false);
    if (!aviso || avisoEnfocado) return;
    const espera = setTimeout(() => $aviso.set(null), 5000);
    return () => clearTimeout(espera);
  }, [aviso?.id, avisoEnfocado]);

  function alCerrar() {
    $bolsaAbierta.set(false);
    setQuitados(false);
    setFaltaCiudad(false);
    // The element that opened the bag may be gone, like the button of a notice.
    if (document.activeElement === document.body) {
      document.querySelector<HTMLElement>('[data-abrir-bolsa]')?.focus();
    }
  }

  // A modal dialog still lets Tab leave for the browser toolbar.
  function atrapar(e: KeyboardEvent) {
    if (e.key !== 'Tab') return;
    const controles = dialogo.current!.querySelectorAll<HTMLElement>(ENFOCABLES);
    const extremo = controles[e.shiftKey ? 0 : controles.length - 1];
    if (document.activeElement !== extremo && document.activeElement !== titulo.current) return;
    if (document.activeElement === titulo.current && !e.shiftKey) return;
    e.preventDefault();
    controles[e.shiftKey ? controles.length - 1 : 0]?.focus();
  }

  // For controls that disappear once used.
  const enfocarTitulo = () => titulo.current?.focus();
  const cerrar = () => dialogo.current?.close();

  const modo =
    ciudad !== '' && ciudad !== props.ciudadPrincipal
      ? 'otra'
      : eleccion === 'otra'
        ? 'otra'
        : ciudad === props.ciudadPrincipal
          ? 'principal'
          : null;

  const avisado = aviso && lineas.find((l) => l.sku === aviso.sku);

  return (
    <>
      <div class="Bolsa-region" role="status">
        {aviso && !abierta && (
          <div
            class="Bolsa-aviso"
            onFocusIn={() => setAvisoEnfocado(true)}
            onFocusOut={() => setAvisoEnfocado(false)}
          >
            {avisado && <Foto linea={avisado} />}
            <div>
              <p class="Bolsa-avisoTitulo">
                <span aria-hidden="true">✓ </span>Agregado a tu bolsa
              </p>
              {avisado && (
                <p class="Bolsa-avisoNombre">
                  {avisado.nombre} · {avisado.ml} ml
                </p>
              )}
            </div>
            <button type="button" class="Bolsa-enlace" onClick={() => $bolsaAbierta.set(true)}>
              Ver bolsa
            </button>
          </div>
        )}
      </div>

      <dialog
        ref={dialogo}
        class="Bolsa"
        aria-labelledby="Bolsa-titulo"
        onClose={alCerrar}
        onKeyDown={atrapar}
        onClick={(e) => e.target === e.currentTarget && cerrar()}
      >
        <div class="Bolsa-caja">
          <div class="Bolsa-cabecera">
            <h2 id="Bolsa-titulo" ref={titulo} tabIndex={-1}>
              Tu bolsa <span class="Bolsa-cuenta">({total})</span>
            </h2>
            <button
              type="button"
              class="Bolsa-cerrar"
              aria-label="Cerrar la bolsa"
              onClick={cerrar}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>

          {quitados && (
            <p class="Bolsa-nota" role="alert">
              Quitamos de tu bolsa productos que ya no se pueden pedir.
            </p>
          )}

          {!hayItems ? (
            <div class="Bolsa-vacia">
              <p>Tu bolsa está vacía</p>
              <a class="boton" href="/perfumes/">
                Explorar perfumes
              </a>
            </div>
          ) : catalogo.estado === 'error' ? (
            <div class="Bolsa-vacia">
              <p role="alert">No pudimos cargar tu bolsa</p>
              <button
                type="button"
                class="boton"
                onClick={() => {
                  enfocarTitulo();
                  void cargarCatalogo();
                }}
              >
                Reintentar
              </button>
            </div>
          ) : !datos ? (
            <p class="Bolsa-vacia">Cargando tu bolsa…</p>
          ) : (
            <>
              <ul class="Bolsa-lineas" role="list">
                {lineas.map((l) => (
                  <li key={l.sku} class="Bolsa-linea" data-linea={l.sku}>
                    <Foto linea={l} />
                    <div class="Bolsa-datos">
                      <p class="etiqueta">{l.marca}</p>
                      <a class="Bolsa-nombre" href={`/perfumes/${l.slug}/`}>
                        {l.nombre}
                      </a>
                      <p class="Bolsa-detalle">
                        {l.ml} ml · {formatearPrecio(l.precio)} c/u
                      </p>
                    </div>
                    <p class="Bolsa-importe" data-importe>
                      {formatearPrecio(l.precio * l.cantidad)}
                    </p>
                    <div class="Bolsa-controles">
                      <div class="Bolsa-cantidad">
                        <button
                          type="button"
                          aria-label={`Quitar uno de ${l.nombre}, ${l.ml} ml`}
                          onClick={() => {
                            if (l.cantidad === 1) enfocarTitulo();
                            cambiarCantidad(l.sku, l.cantidad - 1);
                          }}
                        >
                          −
                        </button>
                        <span>{l.cantidad}</span>
                        <button
                          type="button"
                          aria-label={`Agregar otro ${l.nombre}, ${l.ml} ml`}
                          onClick={() => cambiarCantidad(l.sku, l.cantidad + 1)}
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        class="Bolsa-enlace"
                        aria-label={`Eliminar ${l.nombre}, ${l.ml} ml`}
                        onClick={() => {
                          enfocarTitulo();
                          cambiarCantidad(l.sku, 0);
                        }}
                      >
                        Eliminar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              {pie()}
            </>
          )}
        </div>
      </dialog>
    </>
  );

  function pie() {
    const bruto = subtotal(lineas);
    const descuento = mejorDescuento(lineas, datos!.promociones, fechaBogota(new Date()));
    const neto = bruto - (descuento?.valor ?? 0);
    const envio = costoEnvio(ciudad, props.tarifas);
    const lista = limpiarCiudad(ciudad) !== '';
    const enlace = enlaceWhatsapp(
      props.numero,
      mensajePedido({
        saludo: props.saludo,
        cierre: props.cierre,
        marca: props.marca,
        lineas,
        descuento,
        ciudad,
        envio,
      }),
    );

    function pedirCiudad() {
      setFaltaCiudad(true);
      dialogo
        .current!.querySelector<HTMLElement>(
          modo === 'otra' ? '.Bolsa-campo input' : '.Bolsa-chip input',
        )
        ?.focus();
    }

    return (
      <div class="Bolsa-pie">
        <dl class="Bolsa-cuentas">
          <div>
            <dt class="etiqueta">Subtotal</dt>
            <dd class="Bolsa-subtotal" data-subtotal>
              {formatearPrecio(bruto)}
            </dd>
          </div>
          {descuento && (
            <>
              <div>
                <dt>Descuento ({descuento.titulo})</dt>
                <dd>-{formatearPrecio(descuento.valor)}</dd>
              </div>
              <div>
                <dt>Total sin envío</dt>
                <dd>{formatearPrecio(neto)}</dd>
              </div>
            </>
          )}
        </dl>

        <fieldset class="Bolsa-ciudad">
          <legend class="etiqueta">Ciudad de envío</legend>
          {(['principal', 'otra'] as const).map((opcion) => (
            <label key={opcion} class="Bolsa-chip">
              <input
                type="radio"
                name="ciudad"
                checked={modo === opcion}
                onChange={() => {
                  setEleccion(opcion);
                  setFaltaCiudad(false);
                  if (opcion === 'principal') $ciudad.set(props.ciudadPrincipal);
                  else if ($ciudad.get() === props.ciudadPrincipal) $ciudad.set('');
                }}
              />
              <span>{opcion === 'principal' ? props.ciudadPrincipal : 'Otra ciudad'}</span>
            </label>
          ))}
          {modo === 'otra' && (
            <label class="Bolsa-campo">
              <span class="solo-lectores">Escribe tu ciudad</span>
              <input
                type="text"
                placeholder="Escribe tu ciudad"
                autocomplete="address-level2"
                maxLength={60}
                value={ciudad}
                onInput={(e) => {
                  setEleccion('otra');
                  $ciudad.set(e.currentTarget.value);
                }}
              />
            </label>
          )}
        </fieldset>
        {faltaCiudad && !lista && (
          <p class="Bolsa-error" role="alert">
            Elige tu ciudad para continuar
          </p>
        )}

        <p class="Bolsa-detalle">
          {envio === null
            ? 'Envío: por confirmar con el asesor'
            : `Envío: ${formatearPrecio(envio)} · Total: ${formatearPrecio(neto + envio)}`}
        </p>

        {lista ? (
          <a
            class="boton"
            href={enlace}
            target="_blank"
            rel="noopener"
            onClick={() => medir('begin_checkout', lineas.map(articulo), descuento?.valor)}
          >
            Finalizar por WhatsApp
          </a>
        ) : (
          <button type="button" class="boton" onClick={pedirCiudad}>
            Finalizar por WhatsApp
          </button>
        )}
        <button type="button" class="boton boton--borde" onClick={cerrar}>
          Seguir comprando
        </button>
        <button
          type="button"
          class="Bolsa-enlace Bolsa-vaciar"
          onClick={() => {
            enfocarTitulo();
            vaciar();
          }}
        >
          Vaciar bolsa
        </button>
      </div>
    );
  }
}

function Foto({ linea }: { linea: Linea }) {
  return (
    <img
      class="Bolsa-foto"
      src={linea.imagen.src}
      width={linea.imagen.ancho}
      height={linea.imagen.alto}
      alt={linea.alt}
    />
  );
}
