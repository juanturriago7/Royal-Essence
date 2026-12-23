import { useStore } from '@nanostores/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  escribirEstado,
  ESTADO_INICIAL,
  filtrar,
  leerEstado,
  SIN_CLASIFICAR,
  sinFamiliaOcultos,
  type EstadoFiltros,
  type IndiceProducto,
  type Opcion,
  type OpcionesFiltros,
} from '../lib/filtros';
import { enlaceWhatsapp } from '../lib/whatsapp';
import { $favoritos } from '../stores/favoritos';
import './Filtros.css';

interface Props {
  indice: IndiceProducto[];
  opciones: OpcionesFiltros;
  numero: string;
  saludoBusqueda: string;
  total: number;
}

const perfumes = (n: number) => (n === 1 ? 'perfume' : 'perfumes');

const ORDENAR: Opcion[] = [
  { valor: 'seleccion', nombre: 'Selección' },
  { valor: 'precio-asc', nombre: 'Precio: menor a mayor' },
  { valor: 'precio-desc', nombre: 'Precio: mayor a menor' },
  { valor: 'marca', nombre: 'Por marca' },
];
const PRECIOS: Opcion[] = [
  { valor: 'hasta-180', nombre: 'Hasta $180.000' },
  { valor: '180-200', nombre: '$180.000 a $200.000' },
  { valor: '200-230', nombre: '$200.000 a $230.000' },
  { valor: 'mas-230', nombre: 'Más de $230.000' },
  { valor: 'por-confirmar', nombre: 'Precio por confirmar' },
];
const NINGUNO: string[] = [];
const sinFavoritos = () => NINGUNO;
const GENEROS = [null, 'Hombre', 'Mujer', 'Unisex'] as const;

function Lista(props: {
  etiqueta: string;
  valor: string;
  opciones: Opcion[];
  vacio?: string;
  alElegir: (valor: string) => void;
}) {
  return (
    <label class="Filtros-lista">
      <span class="etiqueta">{props.etiqueta}</span>
      <select value={props.valor} onChange={(e) => props.alElegir(e.currentTarget.value)}>
        {props.vacio && <option value="">{props.vacio}</option>}
        {props.opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.nombre}
          </option>
        ))}
      </select>
    </label>
  );
}

// For controls that disappear once used, so that focus is not lost.
const enfocarTotal = () => document.getElementById('catalogo-total')?.focus();

// The cards stay as server HTML: only hide and reorder them.
function aplicarRejilla(visibles: IndiceProducto[]) {
  const rejilla = document.getElementById('catalogo-rejilla');
  if (!rejilla) return;
  const items = new Map(
    [...rejilla.querySelectorAll<HTMLElement>(':scope > [data-item]')].map((li) => [
      li.dataset['item'],
      li,
    ]),
  );
  for (const li of items.values()) li.hidden = true;
  visibles.forEach(({ slug }, i) => {
    const li = items.get(slug);
    if (!li) return;
    li.hidden = false;
    // Moving a node drops its focus, so only move what is out of place.
    if (rejilla.children[i] !== li) rejilla.insertBefore(li, rejilla.children[i] ?? null);
  });
}

function aplicarTotal(n: number) {
  const total = document.getElementById('catalogo-total');
  const cuenta = total?.querySelector('[data-cuenta]');
  const unidad = total?.querySelector('[data-unidad]');
  if (cuenta) cuenta.textContent = String(n);
  if (unidad) unidad.textContent = perfumes(n);
}

export default function Filtros({ indice, opciones, numero, saludoBusqueda, total }: Props) {
  const [estado, setEstado] = useState(ESTADO_INICIAL);
  const [listo, setListo] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const alternar = useRef<HTMLButtonElement>(null);

  const favoritos = useStore($favoritos, { ssr: sinFavoritos });
  const guardados = new Set(favoritos);

  const visibles = filtrar(indice, estado, guardados);
  const cuenta = listo ? visibles.length : total;
  const ocultos = sinFamiliaOcultos(indice, estado, guardados);
  const activos = [
    estado.genero,
    estado.marca,
    estado.familia,
    estado.categoria,
    estado.precio,
    estado.disponibles,
    estado.favoritos,
  ].filter(Boolean).length;

  useEffect(() => {
    const leer = () => setEstado(leerEstado(new URLSearchParams(location.search), opciones));
    leer();
    setListo(true);
    addEventListener('popstate', leer);
    return () => removeEventListener('popstate', leer);
  }, [opciones]);

  useEffect(() => {
    if (!listo) return;
    const resultado = filtrar(indice, estado, new Set(favoritos));
    aplicarRejilla(resultado);
    aplicarTotal(resultado.length);
    document.documentElement.classList.remove('filtrando');
    // Removing a favorite from this view hides the card that had the focus.
    if (document.activeElement?.closest('[data-item][hidden]')) enfocarTotal();
  }, [indice, estado, listo, favoritos]);

  function cambiar(cambios: Partial<EstadoFiltros>, historial: 'push' | 'replace' = 'push') {
    const nuevo = { ...estado, ...cambios };
    const consulta = escribirEstado(nuevo, location.search);
    // Compared in the same encoding, so that a no-op adds no history entry.
    if (consulta !== escribirEstado(estado, location.search)) {
      history[`${historial}State`](null, '', location.pathname + consulta + location.hash);
    }
    setEstado(nuevo);
  }
  const limpiar = () => cambiar({ ...ESTADO_INICIAL, orden: estado.orden });

  return (
    <div class="Filtros">
      <form autocomplete="off" onSubmit={(e) => e.preventDefault()}>
        <fieldset class="Filtros-campos" disabled={!listo}>
          <legend class="solo-lectores">Buscar y filtrar perfumes</legend>
          <input
            class="Filtros-buscar"
            type="search"
            aria-label="Buscar por nombre o marca"
            placeholder="Buscar por nombre o marca"
            value={estado.q}
            onInput={(e) => cambiar({ q: e.currentTarget.value }, 'replace')}
          />
          <div class="Filtros-segmento" role="group" aria-label="Mostrar">
            {[false, true].map((destacados) => (
              <button
                key={String(destacados)}
                type="button"
                class="Filtros-opcion"
                aria-pressed={estado.destacados === destacados}
                onClick={() => cambiar({ destacados })}
              >
                {destacados ? 'Destacados' : 'Todo'}
              </button>
            ))}
          </div>
          <button
            ref={alternar}
            type="button"
            class="Filtros-opcion Filtros-alternar"
            aria-expanded={abierto}
            aria-controls="Filtros-panel"
            onClick={() => setAbierto(!abierto)}
          >
            Filtros{activos > 0 && ` (${activos})`}
          </button>
          <div class="Filtros-orden">
            <Lista
              etiqueta="Ordenar"
              valor={estado.orden}
              opciones={ORDENAR}
              alElegir={(v) => cambiar({ orden: v as EstadoFiltros['orden'] })}
            />
          </div>
          <div
            id="Filtros-panel"
            class={`Filtros-panel${abierto ? ' Filtros-panel--abierto' : ''}`}
          >
            <div class="Filtros-genero" role="radiogroup" aria-label="Género">
              <span class="etiqueta" aria-hidden="true">
                Género
              </span>
              {GENEROS.map((genero) => (
                <label key={genero ?? 'todos'} class="Filtros-chip">
                  <input
                    type="radio"
                    name="genero"
                    checked={estado.genero === genero}
                    onChange={() => cambiar({ genero })}
                  />
                  <span class="Filtros-opcion">{genero ?? 'Todos'}</span>
                </label>
              ))}
            </div>
            <Lista
              etiqueta="Marca"
              vacio="Todas"
              valor={estado.marca ?? ''}
              opciones={opciones.marcas}
              alElegir={(v) => cambiar({ marca: v || null })}
            />
            <Lista
              etiqueta="Familia"
              vacio="Todas"
              valor={estado.familia ?? ''}
              opciones={[...opciones.familias, { valor: SIN_CLASIFICAR, nombre: 'Sin clasificar' }]}
              alElegir={(v) => cambiar({ familia: v || null })}
            />
            {opciones.categorias.length > 1 && (
              <Lista
                etiqueta="Categoría"
                vacio="Todas"
                valor={estado.categoria ?? ''}
                opciones={opciones.categorias}
                alElegir={(v) => cambiar({ categoria: v || null })}
              />
            )}
            <Lista
              etiqueta="Precio"
              vacio="Todos"
              valor={estado.precio ?? ''}
              opciones={PRECIOS}
              alElegir={(v) => cambiar({ precio: (v || null) as EstadoFiltros['precio'] })}
            />
            <label class="Filtros-casilla">
              <input
                type="checkbox"
                checked={estado.disponibles}
                onChange={(e) => cambiar({ disponibles: e.currentTarget.checked })}
              />
              Solo disponibles
            </label>
            <label class="Filtros-casilla">
              <input
                type="checkbox"
                checked={estado.favoritos}
                onChange={(e) => cambiar({ favoritos: e.currentTarget.checked })}
              />
              Solo favoritos
            </label>
            <button type="button" class="Filtros-enlace" onClick={limpiar}>
              Limpiar filtros
            </button>
            <button
              type="button"
              class="boton Filtros-ver"
              onClick={() => {
                setAbierto(false);
                alternar.current?.focus();
              }}
            >
              Ver {cuenta} {perfumes(cuenta)}
            </button>
          </div>
        </fieldset>
      </form>
      {ocultos > 0 && (
        <p class="Filtros-aviso">
          {ocultos} {perfumes(ocultos)} no {ocultos === 1 ? 'tiene' : 'tienen'} familia olfativa
          registrada
          <button
            type="button"
            class="Filtros-enlace"
            onClick={() => {
              cambiar({ familia: SIN_CLASIFICAR });
              enfocarTotal();
            }}
          >
            {ocultos === 1 ? 'Verlo' : 'Verlos'}
          </button>
        </p>
      )}
      {listo && estado.favoritos && favoritos.length === 0 && (
        <div class="Filtros-vacio">
          <p>Aún no tienes favoritos. Toca el corazón de un perfume para guardarlo aquí.</p>
          <button
            type="button"
            class="boton boton--borde"
            onClick={() => {
              limpiar();
              enfocarTotal();
            }}
          >
            Ver todo el catálogo
          </button>
        </div>
      )}
      {listo && visibles.length === 0 && !(estado.favoritos && favoritos.length === 0) && (
        <div class="Filtros-vacio">
          <p>No encontramos perfumes con esa búsqueda.</p>
          <div>
            <button
              type="button"
              class="boton boton--borde"
              onClick={() => {
                limpiar();
                enfocarTotal();
              }}
            >
              Limpiar filtros
            </button>
            <a
              class="boton"
              href={enlaceWhatsapp(
                numero,
                [saludoBusqueda, estado.q.trim()].filter(Boolean).join('\n'),
              )}
              target="_blank"
              rel="noopener"
            >
              Preguntar por WhatsApp
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
