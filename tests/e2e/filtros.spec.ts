import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  crearIndice,
  ESTADO_INICIAL,
  filtrar,
  opcionesDe,
  SIN_CLASIFICAR,
  sinFamiliaOcultos,
  type EstadoFiltros,
} from '../../src/lib/filtros';
import { ordenar } from '../../src/lib/productos';
import { productos } from './catalogo';

const indice = crearIndice(ordenar(productos));
const opciones = opcionesDe(productos);
const estado = (cambios: Partial<EstadoFiltros>) => ({ ...ESTADO_INICIAL, ...cambios });
const esperados = (cambios: Partial<EstadoFiltros>) =>
  filtrar(indice, estado(cambios)).map((p) => p.slug);
const marcaMujer = opciones.marcas.find(
  (m) => esperados({ genero: 'Mujer', marca: m.valor }).length > 0,
)!;

const visibles = (page: Page) =>
  page
    .locator('[data-producto]:visible')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-producto')));
const verProductos = (page: Page, cambios: Partial<EstadoFiltros>) =>
  expect.poll(() => visibles(page)).toEqual(esperados(cambios));

const boton = (page: Page) => page.getByRole('button', { name: /^Filtros/ });
const buscador = (page: Page) => page.getByRole('searchbox', { name: 'Buscar por nombre o marca' });
const genero = (page: Page, nombre: string) => page.getByRole('radio', { name: nombre });
const lista = (page: Page, nombre: string) => page.getByRole('combobox', { name: nombre });
const consulta = (page: Page) => new URL(page.url()).search;

async function abrir(page: Page) {
  await expect(buscador(page)).toBeEnabled();
  if (
    (await boton(page).isVisible()) &&
    (await boton(page).getAttribute('aria-expanded')) !== 'true'
  )
    await boton(page).click();
}

async function ir(page: Page, ruta = '/perfumes/') {
  await page.goto(ruta);
  await abrir(page);
}

test('los filtros actualizan la URL y los resultados', async ({ page }) => {
  await ir(page);
  await genero(page, 'Mujer').check();
  await lista(page, 'Marca').selectOption(marcaMujer.valor);
  const conMarca = { genero: 'Mujer', marca: marcaMujer.valor } as const;
  await verProductos(page, conMarca);
  const precio = (['hasta-180', '180-200', '200-230', 'mas-230', 'por-confirmar'] as const).find(
    (t) => esperados({ ...conMarca, precio: t }).length > 0,
  )!;
  await lista(page, 'Precio').selectOption(precio);
  await verProductos(page, { ...conMarca, precio });
  expect(consulta(page)).toBe(`?genero=Mujer&marca=${marcaMujer.valor}&precio=${precio}`);
  const total = esperados({ ...conMarca, precio }).length;
  await expect(page.locator('#catalogo-total')).toHaveText(
    `${total} ${total === 1 ? 'perfume' : 'perfumes'}`,
  );
});

test('una URL con filtros se abre tal cual', async ({ page }) => {
  await ir(page, '/perfumes/?genero=Mujer&orden=precio-asc');
  await verProductos(page, { genero: 'Mujer', orden: 'precio-asc' });
  await expect(genero(page, 'Mujer')).toBeChecked();
  await expect(lista(page, 'Ordenar')).toHaveValue('precio-asc');
  await expect(page.locator('html')).not.toHaveClass(/filtrando/);
});

test('atrás y adelante restauran controles y resultados', async ({ page }) => {
  await ir(page);
  await genero(page, 'Mujer').check();
  await lista(page, 'Marca').selectOption(marcaMujer.valor);
  await verProductos(page, { genero: 'Mujer', marca: marcaMujer.valor });

  await page.goBack();
  await verProductos(page, { genero: 'Mujer' });
  expect(consulta(page)).toBe('?genero=Mujer');
  await expect(lista(page, 'Marca')).toHaveValue('');
  await expect(genero(page, 'Mujer')).toBeChecked();

  await page.goBack();
  await verProductos(page, {});
  expect(consulta(page)).toBe('');
  await expect(genero(page, 'Todos')).toBeChecked();

  await page.goForward();
  await verProductos(page, { genero: 'Mujer' });
  await expect(genero(page, 'Mujer')).toBeChecked();
});

test('escribir en el buscador filtra sin llenar el historial', async ({ page }) => {
  const q = productos[0]!.marca.toLowerCase();
  await page.goto('/');
  await ir(page);
  await buscador(page).pressSequentially(q);
  await verProductos(page, { q });
  expect(new URL(page.url()).searchParams.get('q')).toBe(q);
  await page.goBack();
  await expect(page).toHaveURL('/');
});

test('avisa de los perfumes sin familia que el filtro oculta', async ({ page }) => {
  const familia = opciones.familias[0]!.valor;
  const ocultos = sinFamiliaOcultos(indice, estado({ familia }));
  test.skip(ocultos === 0, 'Every product has a family');
  await ir(page);
  await lista(page, 'Familia').selectOption(familia);
  await expect(
    page.getByText(
      ocultos === 1
        ? '1 perfume no tiene familia olfativa registrada'
        : `${ocultos} perfumes no tienen familia olfativa registrada`,
    ),
  ).toBeVisible();
  await page.getByRole('button', { name: ocultos === 1 ? 'Verlo' : 'Verlos' }).click();
  await verProductos(page, { familia: SIN_CLASIFICAR });
  expect(consulta(page)).toBe(`?familia=${SIN_CLASIFICAR}`);
  await expect(page.locator('#catalogo-total')).toBeFocused();
});

test('sin resultados ofrece limpiar y preguntar por WhatsApp', async ({ page }) => {
  await ir(page);
  await buscador(page).fill('zzz no existe');
  await expect(page.locator('[data-producto]:visible')).toHaveCount(0);
  const vacio = page.locator('.Filtros-vacio');
  await expect(vacio).toContainText('No encontramos perfumes');
  const href = await vacio.getByRole('link', { name: /WhatsApp/ }).getAttribute('href');
  const url = new URL(href!);
  expect(url.hostname).toBe('wa.me');
  expect(url.searchParams.get('text')).toContain('zzz no existe');
  await vacio.getByRole('button', { name: 'Limpiar filtros' }).click();
  await verProductos(page, {});
  await expect(buscador(page)).toHaveValue('');
  expect(consulta(page)).toBe('');
});

test('se puede filtrar solo con el teclado', async ({ page }) => {
  await page.goto('/perfumes/');
  await expect(buscador(page)).toBeEnabled();
  const movil = await boton(page).isVisible();
  await buscador(page).focus();
  await page.keyboard.press('Tab'); // Todo
  await page.keyboard.press('Tab'); // Destacados
  await page.keyboard.press('Tab');
  if (movil) {
    await expect(boton(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(boton(page)).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
  }
  await expect(lista(page, 'Ordenar')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(genero(page, 'Todos')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(genero(page, 'Hombre')).toBeFocused();
  await verProductos(page, { genero: 'Hombre' });

  const limpiar = page.getByRole('button', { name: 'Limpiar filtros' });
  const cerrar = page.getByRole('button', { name: /^Ver \d+ perfumes?$/ });
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    await expect(page.locator('.Filtros :focus')).toHaveCount(1);
    if (await limpiar.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(limpiar).toBeFocused();
  if (movil) {
    await page.keyboard.press('Tab');
    await expect(cerrar).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(boton(page)).toBeFocused();
    await expect(boton(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(boton(page)).toContainText('1');
  } else {
    await expect(cerrar).toBeHidden();
    await page.keyboard.press('Enter');
    await expect(limpiar).toBeFocused();
    await verProductos(page, {});
  }
});

test('no muestra la categoría si solo hay una', async ({ page }) => {
  test.skip(opciones.categorias.length > 1, 'The catalog has several categories');
  await ir(page);
  await expect(lista(page, 'Categoría')).toHaveCount(0);
});

test('el catálogo filtrado es accesible y no se desborda', async ({ page }) => {
  await ir(page, '/perfumes/?genero=Mujer');
  await verProductos(page, { genero: 'Mujer' });
  for (const ancho of [320, 390, page.viewportSize()!.width]) {
    await page.setViewportSize({ width: ancho, height: 800 });
    await abrir(page);
    const sobra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sobra, `${ancho}px`).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(graves.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    for (const control of await page
      .locator('.Filtros :is(button, select, label:has(input))')
      .all()) {
      if (!(await control.isVisible())) continue;
      expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
  }
});

test('si el filtro no carga, la rejilla aparece igualmente', async ({ page }) => {
  await page.route(/\/_astro\/Filtros[^/]*\.js(\?.*)?$/, (ruta) => ruta.abort());
  await page.goto('/perfumes/?genero=Mujer');
  await expect(page.locator('#catalogo-rejilla')).toBeHidden();
  await expect(page.locator('#catalogo-rejilla')).toBeVisible({ timeout: 10_000 });
  await expect(buscador(page)).toBeDisabled();
});

for (const [consultaInicial, cambios] of [
  ['?orden=precio-desc', { orden: 'precio-desc' }],
  ['?genero=Hombre', { genero: 'Hombre' }],
] as const) {
  test(`volver de una ficha conserva la posición (${consultaInicial})`, async ({ page }) => {
    await ir(page, `/perfumes/${consultaInicial}`);
    await verProductos(page, cambios);
    const slug = esperados(cambios)[30]!;
    const enlace = page.locator(`[data-producto="${slug}"] a`);
    await enlace.scrollIntoViewIfNeeded();
    const antes = await page.evaluate(() => scrollY);
    await enlace.evaluate((a: HTMLElement) => a.click());
    await expect(page).toHaveURL(`/perfumes/${slug}/`);
    await page.goBack();
    await expect(buscador(page)).toBeEnabled();
    await verProductos(page, cambios);
    // Scroll restoration and anchoring can settle a few frames after the grid.
    await page.waitForTimeout(1000);
    expect(Math.abs((await page.evaluate(() => scrollY)) - antes)).toBeLessThanOrEqual(2);
  });
}

test('filtrar conserva los parámetros de campaña', async ({ page }) => {
  await ir(page, '/perfumes/?utm_source=ig&gclid=1&fbclid=2');
  await genero(page, 'Mujer').check();
  await expect.poll(() => consulta(page)).toBe('?utm_source=ig&gclid=1&fbclid=2&genero=Mujer');
  await genero(page, 'Todos').check();
  await expect.poll(() => consulta(page)).toBe('?utm_source=ig&gclid=1&fbclid=2');
});

test('un parámetro ajeno no oculta la rejilla', async ({ page }) => {
  await page.route(/\/_astro\/Filtros[^/]*\.js(\?.*)?$/, (ruta) => ruta.abort());
  await page.goto('/perfumes/?utm_source=ig', { waitUntil: 'domcontentloaded' });
  // Instant check: a retrying assertion would pass once the 3 s fallback fires.
  expect(await page.locator('#catalogo-rejilla').isVisible()).toBe(true);
});
