import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { comprable } from '../../src/lib/bolsa';
import { articulo } from '../../src/lib/medicion';
import { ordenar } from '../../src/lib/productos';
import { fechaBogota, mejorDescuento } from '../../src/lib/promociones';
import { productos } from './catalogo';

// No stored decision: these tests are the ones that meet the banner.
test.use({ storageState: { cookies: [], origins: [] } });

const promociones = JSON.parse(readFileSync('src/content/promociones.json', 'utf8'));
const tienda = JSON.parse(readFileSync('src/config/tienda.json', 'utf8'));
const ID = 'GTM-TEST123';
const simples = ordenar(productos).filter(
  (p) => p.variantes.length === 1 && comprable(p.variantes[0]!),
);
const uno = simples[0]!;
const sinPrecio = productos.find((p) => p.variantes.every((v) => v.precio === null));
const FICHA = `/perfumes/${uno.slug}/`;
const item = articulo({
  ...uno,
  ...uno.variantes[0]!,
  precio: uno.variantes[0]!.precio!,
  cantidad: 1,
});

// The checkout value for two units, with whatever promotion is running.
const linea = { ...uno, ...uno.variantes[0]!, precio: item.price, cantidad: 2, alt: '' };
const descuento =
  mejorDescuento(
    [{ ...linea, imagen: { src: '', ancho: 0, alto: 0 } }],
    promociones,
    fechaBogota(new Date()),
  )?.valor ?? 0;

// Serves every page with the given container ID. Google is answered here with an empty
// script, and any other request that leaves localhost is aborted: nothing is contacted.
async function conGtm(page: Page, id = ID) {
  const gtm: string[] = [];
  const ajenas: string[] = [];
  await page.context().route('**/*', async (ruta) => {
    const peticion = ruta.request();
    const url = new URL(peticion.url());
    if (url.hostname === 'localhost') {
      if (peticion.resourceType() !== 'document') return ruta.fallback();
      const respuesta = await ruta.fetch();
      const body = (await respuesta.text()).replace(/data-gtm="[^"]*"/, `data-gtm="${id}"`);
      return ruta.fulfill({ response: respuesta, body });
    }
    if (url.origin === 'https://www.googletagmanager.com') {
      gtm.push(url.href);
      return ruta.fulfill({ contentType: 'text/javascript', body: '' });
    }
    ajenas.push(url.href);
    return ruta.abort();
  });
  return { gtm, ajenas };
}

let registro: Awaited<ReturnType<typeof conGtm>>;
test.afterEach(() => expect(registro.ajenas, 'peticiones ajenas').toEqual([]));

const banner = (page: Page) => page.getByRole('region', { name: 'Cookies' });
const aceptar = (page: Page) => banner(page).getByRole('button', { name: 'Aceptar' });
const rechazar = (page: Page) => banner(page).getByRole('button', { name: 'Rechazar' });
const preferencias = (page: Page) => page.getByRole('button', { name: 'Preferencias de cookies' });
const agregarFicha = (page: Page) => page.getByRole('button', { name: /^Agregar a la bolsa / });
const bolsa = (page: Page) => page.getByRole('dialog', { name: /Tu bolsa/ });

// gtag() pushes `arguments` objects: they are marked so that an array cannot pass for one.
const capa = (page: Page) =>
  page.evaluate(() =>
    (((window as { dataLayer?: unknown[] }).dataLayer ?? []) as Record<string, unknown>[]).map(
      (e) =>
        Object.prototype.toString.call(e) === '[object Arguments]'
          ? ['gtag', ...Array.from(e as unknown as ArrayLike<unknown>)]
          : e,
    ),
  );
const hayCapa = (page: Page) => page.evaluate(() => 'dataLayer' in window);

async function eventos(page: Page, nombre: string) {
  const entradas = (await capa(page)) as { event?: string }[];
  return entradas.flatMap((e, i) => {
    if (e.event !== nombre) return [];
    expect(entradas[i - 1], `antes de ${nombre}`).toEqual({ ecommerce: null });
    return [e];
  });
}
const cuantos = (page: Page, nombre: string) => async () => (await eventos(page, nombre)).length;

// Keeps the WhatsApp links from being followed.
const noSalir = (page: Page) =>
  page.evaluate(() =>
    document.addEventListener('click', (e) => {
      if ((e.target as Element).closest('a[href^="https://wa.me"]')) e.preventDefault();
    }),
  );

async function comprar(page: Page) {
  await page.goto(FICHA);
  await noSalir(page);
  await agregarFicha(page).click();
  await bolsa(page).getByRole('radio', { name: tienda.direccion.ciudad }).check();
  await bolsa(page).getByRole('link', { name: 'Finalizar por WhatsApp' }).click();
}

test('sin ID no hay aviso, ni medición, ni peticiones externas', async ({ page }) => {
  registro = await conGtm(page, 'ninguno');
  await comprar(page);
  await expect(banner(page)).toHaveCount(0);
  await expect(preferencias(page)).toHaveCount(0);
  await expect(bolsa(page).locator('[data-linea]')).toHaveCount(1);
  expect(await hayCapa(page)).toBe(false);
  expect(registro.gtm).toEqual([]);
});

test('sin decidir no se carga ni se guarda nada', async ({ page }) => {
  registro = await conGtm(page);
  await comprar(page);
  await expect(banner(page)).toContainText(
    'Usamos cookies de medición y publicidad solo si las aceptas.',
  );
  await expect(banner(page).getByRole('link')).toHaveAttribute('href', '/privacidad/');
  expect(await hayCapa(page)).toBe(false);
  expect(registro.gtm).toEqual([]);
});

test('al rechazar, el aviso no vuelve y no se carga nada', async ({ page }) => {
  registro = await conGtm(page);
  await page.goto(FICHA);
  await rechazar(page).click();
  await expect(banner(page)).toBeHidden();
  await page.reload();
  await comprar(page);
  await expect(banner(page)).toBeHidden();
  expect(await hayCapa(page)).toBe(false);
  expect(registro.gtm).toEqual([]);
});

test('al aceptar carga GTM una vez, con el consentimiento por delante', async ({ page }) => {
  registro = await conGtm(page);
  await page.goto('/perfumes/');
  await aceptar(page).click();
  await expect(banner(page)).toBeHidden();
  await expect
    .poll(() => registro.gtm)
    .toEqual([`https://www.googletagmanager.com/gtm.js?id=${ID}`]);
  const permisos = (valor: string) => ({
    ad_storage: valor,
    ad_user_data: valor,
    ad_personalization: valor,
    analytics_storage: valor,
  });
  const [porDefecto, cambio, inicio] = await capa(page);
  expect(porDefecto).toEqual(['gtag', 'consent', 'default', permisos('denied')]);
  expect(cambio).toEqual(['gtag', 'consent', 'update', permisos('granted')]);
  expect(inicio).toEqual({ 'gtm.start': expect.any(Number), event: 'gtm.js' });
});

test('view_item, add_to_cart y begin_checkout', async ({ page }) => {
  registro = await conGtm(page);
  await page.goto(FICHA);
  await noSalir(page);
  await page.getByRole('link', { name: 'Preguntar por WhatsApp' }).click();
  await aceptar(page).click();
  await expect.poll(cuantos(page, 'view_item')).toBe(1);
  expect((await eventos(page, 'view_item'))[0]).toEqual({
    event: 'view_item',
    ecommerce: { currency: 'COP', value: item.price, items: [item] },
  });
  await page.getByRole('link', { name: 'Preguntar por WhatsApp' }).click();
  expect(await eventos(page, 'begin_checkout')).toEqual([]);

  await agregarFicha(page).click();
  await expect.poll(cuantos(page, 'add_to_cart')).toBe(1);
  await bolsa(page)
    .getByRole('button', { name: /^Agregar otro/ })
    .click();
  await expect.poll(cuantos(page, 'add_to_cart')).toBe(2);
  for (const evento of await eventos(page, 'add_to_cart')) {
    expect(evento).toEqual({
      event: 'add_to_cart',
      ecommerce: { currency: 'COP', value: item.price, items: [item] },
    });
  }
  await bolsa(page)
    .getByRole('button', { name: /^Quitar uno/ })
    .click();
  await bolsa(page)
    .getByRole('button', { name: /^Agregar otro/ })
    .click();
  await expect.poll(cuantos(page, 'add_to_cart')).toBe(3);

  await bolsa(page).getByRole('radio', { name: tienda.direccion.ciudad }).check();
  await bolsa(page).getByRole('link', { name: 'Finalizar por WhatsApp' }).click();
  expect(await eventos(page, 'begin_checkout')).toEqual([
    {
      event: 'begin_checkout',
      ecommerce: {
        currency: 'COP',
        value: item.price * 2 - descuento,
        items: [{ ...item, quantity: 2 }],
      },
    },
  ]);
  expect(await eventos(page, 'view_item')).toHaveLength(1);
  expect(JSON.stringify(await capa(page))).not.toContain(tienda.direccion.ciudad);

  // Stored consent: active from the start, one view per page view.
  await page.reload();
  await expect.poll(cuantos(page, 'view_item')).toBe(1);
  await expect(banner(page)).toBeHidden();
});

test('un producto sin precio no envía view_item', async ({ page }) => {
  registro = await conGtm(page);
  test.skip(!sinPrecio, 'Every product has a price');
  await page.goto(`/perfumes/${sinPrecio!.slug}/`);
  await aceptar(page).click();
  await expect.poll(() => registro.gtm.length).toBe(1);
  expect(await eventos(page, 'view_item')).toEqual([]);
});

test('se puede cambiar la decisión desde el pie', async ({ page }) => {
  registro = await conGtm(page);
  await page.goto(FICHA);
  await aceptar(page).click();
  await expect.poll(() => registro.gtm.length).toBe(1);

  await preferencias(page).click();
  await expect(banner(page)).toBeVisible();
  await expect(banner(page)).toBeFocused();
  // What the page did right before reloading, kept for after it.
  await page.evaluate(() => {
    document.cookie = '_ga=1; path=/';
    document.cookie = '_gcl_au=1; path=/';
    document.cookie = 'propia=1; path=/';
    addEventListener('pagehide', () => {
      const capa = (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer;
      sessionStorage.setItem('capa', JSON.stringify(Array.from(capa.at(-1)!)));
    });
  });
  const recarga = page.waitForEvent('load');
  await rechazar(page).click();
  await recarga;
  await expect(preferencias(page)).toBeVisible();
  await expect(banner(page)).toBeHidden();
  expect(await hayCapa(page)).toBe(false);
  expect(registro.gtm).toHaveLength(1);
  expect(JSON.parse((await page.evaluate(() => sessionStorage.getItem('capa')))!)).toEqual([
    'consent',
    'update',
    {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
    },
  ]);
  expect(await page.evaluate(() => document.cookie)).toBe('propia=1');
});

for (const decision of [aceptar, rechazar]) {
  test(`decidir con ${decision.name} deja el foco en el contenido`, async ({ page }) => {
    registro = await conGtm(page);
    await page.goto(FICHA);
    await decision(page).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#contenido')).toBeFocused();
  });
}

test.describe('primera visita con la entrada', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' }, hasTouch: true });

  // Slows the entrance down, so that a loaded machine can still tap during it.
  const frenar = (page: Page) =>
    page.addInitScript(() => {
      // Applied before the first paint: an entrance can end before DOMContentLoaded.
      const hoja = new CSSStyleSheet();
      hoja.replaceSync(
        '[data-entrada], [data-consentimiento] { animation-duration: 60s !important; }',
      );
      document.adoptedStyleSheets = [hoja];
    });

  for (const sitio of ['sobre Aceptar', 'en el centro']) {
    test(`un toque ${sitio} solo quita la entrada`, async ({ page }) => {
      registro = await conGtm(page);
      await frenar(page);
      await page.goto('/');
      await expect(page.locator('[data-consentimiento]')).not.toHaveAttribute('hidden');
      await expect(page.locator('[data-entrada]')).toBeVisible();
      await expect(banner(page)).toBeHidden();
      const boton = (await page.locator('[data-decidir="aceptado"]').boundingBox())!;
      const { width, height } = page.viewportSize()!;
      const punto =
        sitio === 'en el centro'
          ? { x: width / 2, y: height / 2 }
          : { x: boton.x + boton.width / 2, y: boton.y + boton.height / 2 };
      await page.touchscreen.tap(punto.x, punto.y);
      await expect(page.locator('[data-entrada]')).toBeHidden();
      await expect(banner(page)).toBeVisible();
      // Long enough for a click that went through to have acted.
      await page.waitForTimeout(500);
      await expect(page).toHaveURL('/');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem('re:consentimiento'))).toBeNull();
      expect(registro.gtm).toEqual([]);
    });
  }

  test('sin tocar nada, el aviso aparece cuando la entrada termina', async ({ page }) => {
    registro = await conGtm(page);
    await page.goto('/');
    await expect(banner(page)).toBeVisible();
    await expect(page.locator('[data-entrada]')).toBeHidden();
    await expect(page.locator('html')).not.toHaveClass(/\bentrada\b/);
  });
});

test('a 390 px el aviso no estorba la compra', async ({ page }) => {
  registro = await conGtm(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(FICHA);
  await expect(banner(page)).toBeVisible();
  const aviso = (await banner(page).boundingBox())!;
  const barra = (await page.locator('.barra-compra').boundingBox())!;
  expect(aviso.y + aviso.height).toBeLessThanOrEqual(barra.y + 0.5);

  const si = (await aceptar(page).boundingBox())!;
  const no = (await rechazar(page).boundingBox())!;
  expect([si.width, si.height]).toEqual([no.width, no.height]);
  expect(si.height).toBeGreaterThanOrEqual(44);
  for (const boton of [aceptar(page), rechazar(page)]) {
    for (let i = 0; i < 6 && !(await boton.evaluate((b) => b === document.activeElement)); i++) {
      await page.keyboard.press('Tab');
    }
    await expect(boton).toBeFocused();
  }
  const { violations } = await new AxeBuilder({ page }).analyze();
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(graves.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);

  // Nothing at the end of the page stays under the banner.
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const fin = (await page.locator('footer .cierre').boundingBox())!;
  expect(fin.y + fin.height).toBeLessThanOrEqual((await banner(page).boundingBox())!.y + 0.5);

  await page.goto('/perfumes/');
  await noSalir(page);
  await page
    .locator(`[data-producto="${uno.slug}"]`)
    .getByRole('button', { name: `Agregar ${uno.nombre} a la bolsa` })
    .click();
  await bolsa(page).getByRole('radio', { name: tienda.direccion.ciudad }).check();
  await bolsa(page).getByRole('link', { name: 'Finalizar por WhatsApp' }).click();
  await expect(bolsa(page).locator('[data-linea]')).toHaveCount(1);
});
