// GA4 events through Google Tag Manager. Nothing is loaded or recorded until
// activarMedicion runs, which only happens with consent.
import type { Linea } from './bolsa';

export interface ArticuloGa {
  item_id: string;
  item_name: string;
  item_brand: string;
  item_variant: string;
  price: number;
  quantity: number;
}
export type Evento = 'view_item' | 'add_to_cart' | 'begin_checkout';

export const ID_GTM = /^GTM-[A-Z0-9]+$/;

let activa = false;
const alActivarse: (() => void)[] = [];
const capa = () => (window as { dataLayer?: unknown[] }).dataLayer!;

export function articulo(
  l: Pick<Linea, 'sku' | 'marca' | 'nombre' | 'ml' | 'precio' | 'cantidad'>,
): ArticuloGa {
  return {
    item_id: l.sku,
    item_name: l.nombre,
    item_brand: l.marca,
    item_variant: `${l.ml} ml`,
    price: l.precio,
    quantity: l.cantidad,
  };
}

export function datosEvento(evento: Evento, articulos: ArticuloGa[], descuento = 0): object {
  const bruto = articulos.reduce((total, a) => total + a.price * a.quantity, 0);
  return {
    event: evento,
    ecommerce: { currency: 'COP', value: bruto - descuento, items: articulos },
  };
}

export const medicionActiva = () => activa;

// Events before consent are dropped, not queued.
export function medir(evento: Evento, articulos: ArticuloGa[], descuento?: number): void {
  if (!activa) return;
  try {
    capa().push({ ecommerce: null });
    capa().push(datosEvento(evento, articulos, descuento));
  } catch {
    // A broken tag must never break the shop.
  }
}

export function alActivar(accion: () => void): void {
  if (activa) accion();
  else alActivarse.push(accion);
}

const permisos = (valor: 'denied' | 'granted') => ({
  ad_storage: valor,
  ad_user_data: valor,
  ad_personalization: valor,
  analytics_storage: valor,
});

// GTM ignores consent commands sent as arrays: it needs the `arguments` object.
const gtag: (...orden: unknown[]) => void = function () {
  // eslint-disable-next-line prefer-rest-params
  capa().push(arguments);
};

const COOKIE_DE_ETIQUETA = /^(_ga.*|_gid|_gcl.*|_fbp|_fbc)$/;

// The assignments to document.cookie that expire the tag cookies. Tags set them on the
// host or on a parent domain, and each one only expires with the same domain.
export function caducarCookies(cookie: string, host: string): string[] {
  const partes = host.split('.');
  const dominios = [
    '',
    ...partes.slice(0, -1).map((_, i) => `; domain=${partes.slice(i).join('.')}`),
  ];
  return cookie
    .split(';')
    .map((par) => par.split('=')[0]!.trim())
    .filter((nombre) => COOKIE_DE_ETIQUETA.test(nombre))
    .flatMap((nombre) => dominios.map((d) => `${nombre}=; max-age=0; path=/${d}`));
}

// For a page where the tags are already running and consent has just been withdrawn.
export function retirarMedicion(): void {
  try {
    gtag('consent', 'update', permisos('denied'));
    for (const orden of caducarCookies(document.cookie, location.hostname)) {
      document.cookie = orden;
    }
  } catch {
    // The reload that follows still leaves the tags out.
  }
}

export function activarMedicion(gtmId: string): void {
  if (activa || !ID_GTM.test(gtmId)) return;
  const ventana = window as { dataLayer?: unknown[] };
  ventana.dataLayer ??= [];
  gtag('consent', 'default', permisos('denied'));
  gtag('consent', 'update', permisos('granted'));
  capa().push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${gtmId}`;
  document.head.append(script);
  activa = true;
  for (const accion of alActivarse.splice(0)) accion();
}
