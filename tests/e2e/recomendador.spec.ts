import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { textoPlano } from '../../src/lib/textos';
import type { CatalogoCliente } from '../../src/lib/catalogoCliente';
import {
  FAMILIAS,
  OCASIONES,
  recomendar,
  TOPES,
  type Respuestas,
} from '../../src/lib/recomendador';
import { formatearPrecio } from '../../src/lib/precios';
import { readFileSync } from 'node:fs';
import { productos } from './catalogo';

const leer = (ruta: string) => JSON.parse(readFileSync(ruta, 'utf8'));
const tienda = leer('src/config/tienda.json');
const contenido = leer('src/config/contenido.json');
const RUTA = '/encuentra-tu-aroma/';
const PREGUNTAS = [
  '¿Qué aromas te gustan más?',
  '¿Cuándo lo vas a usar?',
  '¿Cuánto quieres invertir?',
] as const;
const sinFamilia = productos.filter((p) => p.familia === null).length;

const combinaciones: Respuestas[] = [null, ...FAMILIAS.map((f) => f.valor)].flatMap((familia) =>
  [null, ...OCASIONES.map((o) => o.valor)].flatMap((ocasion) =>
    [null, ...TOPES].map((tope) => ({ familia, ocasion, tope })),
  ),
);

async function catalogo(request: APIRequestContext) {
  return (await (await request.get('/datos/catalogo.json')).json()) as CatalogoCliente;
}

const titulo = (page: Page, nombre: string | RegExp) =>
  page.getByRole('heading', { level: 2, name: nombre });
const opcion = (page: Page, nombre: string) =>
  page.locator('.Recomendador-opcion', { has: page.getByText(nombre, { exact: true }) });
const resultados = (page: Page) => page.locator('.Recomendador-resultado');

const nombres = (r: Respuestas) => [
  r.familia ?? 'Sorpréndeme',
  r.ocasion ?? 'Para todo',
  r.tope === null ? 'Sin límite' : `Hasta ${formatearPrecio(r.tope)}`,
];

async function responder(page: Page, r: Respuestas) {
  for (const nombre of nombres(r)) await opcion(page, nombre).click();
}

async function accesible(page: Page) {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(graves.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  for (const control of await page.locator('.Recomendador :is(a, button)').all()) {
    if (!(await control.isVisible())) continue;
    expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
}

test('tres respuestas dan hasta tres perfumes con su motivo', async ({ page, request }) => {
  const { productos: ps } = await catalogo(request);
  const respuestas = combinaciones.find(
    (r) => r.familia && r.ocasion && r.tope && recomendar(ps, r).opciones.length === 3,
  )!;
  const { opciones } = recomendar(ps, respuestas);
  await page.goto(RUTA);
  await expect(page.locator('h1')).toHaveText(textoPlano(contenido['recomendador.titulo']));
  await accesible(page);
  await responder(page, respuestas);

  await expect(resultados(page)).toHaveCount(opciones.length);
  for (const [i, { producto, motivo }] of opciones.entries()) {
    const tarjeta = resultados(page).nth(i);
    await expect(tarjeta.getByRole('link', { name: producto.nombre })).toHaveAttribute(
      'href',
      `/perfumes/${producto.slug}/`,
    );
    await expect(tarjeta.getByText(motivo)).toBeVisible();
    await expect(
      tarjeta.getByRole('button', { name: `Agregar ${producto.nombre} a la bolsa` }),
    ).toBeVisible();
  }
  // 901 px is where the header menu becomes a row.
  for (const ancho of [320, 901, page.viewportSize()!.width]) {
    await page.setViewportSize({ width: ancho, height: 800 });
    await accesible(page);
  }

  await resultados(page)
    .first()
    .getByRole('button', { name: /^Agregar/ })
    .click();
  const bolsa = page.getByRole('dialog', { name: /Tu bolsa/ });
  await expect(bolsa).toBeVisible();
  await expect(bolsa.locator(`[data-linea="${opciones[0]!.variante.sku}"]`)).toBeVisible();
});

test('avisa de los perfumes sin familia y los enlaza', async ({ page }) => {
  test.skip(sinFamilia === 0, 'Every product has a family');
  await page.goto(RUTA);
  await responder(page, { familia: null, ocasion: null, tope: null });
  const aviso = page.locator('.Recomendador-aviso');
  await expect(aviso).toContainText(
    sinFamilia === 1
      ? '1 perfume aún no tiene familia olfativa registrada y no entra en esta recomendación'
      : `${sinFamilia} perfumes aún no tienen familia olfativa registrada y no entran en esta recomendación`,
  );
  await aviso.getByRole('link').click();
  await expect(page).toHaveURL('/perfumes/?familia=sin-clasificar');
  await expect(page.locator('#catalogo-total [data-cuenta]')).toHaveText(String(sinFamilia));
});

test('volver conserva la respuesta y empezar de nuevo la borra', async ({ page }) => {
  const volver = page.getByRole('button', { name: 'Volver a la pregunta anterior' });
  await page.goto(RUTA);
  await opcion(page, 'Gourmand').click();
  await opcion(page, 'Noche').click();
  await volver.click();
  await expect(titulo(page, PREGUNTAS[1])).toBeFocused();
  await expect(opcion(page, 'Noche')).toHaveAttribute('aria-pressed', 'true');
  await volver.click();
  await expect(opcion(page, 'Gourmand')).toHaveAttribute('aria-pressed', 'true');
  await expect(volver).toHaveCount(0);

  await responder(page, { familia: 'Gourmand', ocasion: 'Noche', tope: null });
  await page.getByRole('button', { name: 'Empezar de nuevo' }).click();
  await expect(titulo(page, PREGUNTAS[0])).toBeFocused();
  await expect(page.locator('.Recomendador-opcion[aria-pressed="true"]')).toHaveCount(0);
});

test('con el teclado el foco pasa a cada pregunta nueva', async ({ page }) => {
  await page.goto(RUTA);
  const primera = page.locator('.Recomendador-opcion').first();
  await expect(primera).toBeEnabled();
  await expect(titulo(page, PREGUNTAS[0])).not.toBeFocused();
  await primera.focus();
  for (const siguiente of [PREGUNTAS[1], PREGUNTAS[2], /perfume/]) {
    await page.keyboard.press('Enter');
    await expect(titulo(page, siguiente)).toBeFocused();
    await page.keyboard.press('Tab');
  }
});

test('sin coincidencias lo dice y ofrece un asesor', async ({ page, request }) => {
  const { productos: ps } = await catalogo(request);
  const respuestas = combinaciones.find((r) => recomendar(ps, r).opciones.length === 0);
  test.skip(!respuestas, 'Every combination has results');
  await page.goto(RUTA);
  await responder(page, respuestas!);
  await expect(titulo(page, 'No encontramos un perfume con esas respuestas.')).toBeFocused();
  await expect(resultados(page)).toHaveCount(0);
  const asesor = page.locator('.Recomendador').getByRole('link', { name: 'Hablar con un asesor' });
  const url = new URL((await asesor.getAttribute('href'))!);
  expect(url.hostname + url.pathname).toBe(`wa.me/${tienda.whatsapp.numero}`);
  expect(url.searchParams.get('text')).toBe(tienda.whatsapp.saludoAsesoria);
  if (sinFamilia > 0) await expect(page.locator('.Recomendador-aviso')).toBeVisible();
  await accesible(page);
});

test('si el catálogo no carga se puede reintentar', async ({ page }) => {
  let fallar = true;
  await page.route('**/datos/catalogo.json', (ruta) => (fallar ? ruta.abort() : ruta.continue()));
  await page.goto(RUTA);
  await responder(page, { familia: null, ocasion: null, tope: null });
  const reintentar = page.getByRole('button', { name: 'Reintentar' });
  await expect(reintentar).toBeVisible();
  fallar = false;
  await reintentar.click();
  await expect(resultados(page)).toHaveCount(3);
  await expect(titulo(page, /perfume/)).toBeFocused();
});

test.describe('sin JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('lo explica y enlaza al catálogo', async ({ page }) => {
    await page.goto(RUTA);
    // Playwright's text engine skips <noscript>, but the rendered text includes it.
    await expect(page.locator('main')).toContainText('El recomendador necesita JavaScript', {
      useInnerText: true,
    });
    await expect(page.locator('main').getByRole('link', { name: 'catálogo' })).toHaveAttribute(
      'href',
      '/perfumes/',
    );
    await expect(page.locator('.Recomendador')).toBeHidden();
  });
});
