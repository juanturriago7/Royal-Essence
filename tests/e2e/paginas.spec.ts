import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { estadoVariante, slugMarca } from '../../src/lib/productos';
import { conPrecio, productos, sinPrecio } from './catalogo';

// Picked by condition, so that filling in pending data does not break the tests.
const dosTamanos = productos.find((p) => p.variantes.length > 1);
const conListas = productos.find((p) => p.notasSalida.length > 1 && p.ocasiones.length > 1);

const fichas = [conPrecio, dosTamanos, sinPrecio].flatMap((p) =>
  p ? [`/perfumes/${p.slug}/`] : [],
);
const rutas = new Set([
  '/',
  '/perfumes/',
  '/encuentra-tu-aroma/',
  ...fichas,
  `/marcas/${slugMarca(productos[0]!.marca)}/`,
]);

for (const ruta of rutas) {
  test(`${ruta} es accesible y no se desborda`, async ({ page }) => {
    await page.goto(ruta);
    await expect(page.locator('h1')).toHaveCount(1);
    const sobra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sobra).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(graves.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
}

test('la home muestra hasta 8 destacados', async ({ page }) => {
  await page.goto('/');
  const total = Math.min(8, productos.filter((p) => p.destacado).length);
  await expect(page.locator('[data-producto]')).toHaveCount(total);
});

test('un producto sin precio lo dice y permite consultar', async ({ page }) => {
  test.skip(!sinPrecio, 'Every variant has a price');
  await page.goto(`/perfumes/${sinPrecio!.slug}/`);
  const ficha = page.locator('main');
  await expect(ficha.getByText('Precio por confirmar').first()).toBeVisible();
  for (const v of sinPrecio!.variantes) {
    await expect(ficha.getByText(estadoVariante(v), { exact: true }).first()).toBeVisible();
  }
  const enlace = ficha.getByRole('link', { name: 'Preguntar por WhatsApp' });
  await expect(enlace).toHaveAttribute('href', /^https:\/\/wa\.me\/57\d{10}\?text=/);
});

test('el primer tabulador salta al contenido', async ({ page }) => {
  await page.goto('/perfumes/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
});

test('los controles principales miden 44 px o más', async ({ page }) => {
  await page.goto(fichas[0] ?? '/perfumes/');
  for (const control of await page.locator('header a, footer a, .boton').all()) {
    if (!(await control.isVisible())) continue;
    const caja = await control.boundingBox();
    expect(caja?.height, await control.innerText()).toBeGreaterThanOrEqual(44);
    expect(caja?.width, await control.innerText()).toBeGreaterThanOrEqual(44);
  }
});

test('una ruta inexistente responde 404', async ({ page }) => {
  expect((await page.goto('/perfumes/no-existe/'))?.status()).toBe(404);
});

test('las notas y ocasiones se separan con comas', async ({ page }) => {
  test.skip(!conListas, 'No product has both lists');
  await page.goto(`/perfumes/${conListas!.slug}/`);
  const ficha = page.locator('main');
  for (const lista of [conListas!.notasSalida, conListas!.ocasiones]) {
    await expect(ficha.getByText(lista.join(', '), { exact: true })).toBeVisible();
  }
});

test('la cabecera fija no tapa el foco después de saltar al contenido', async ({ page }) => {
  for (const ancho of [320, page.viewportSize()!.width]) {
    await page.setViewportSize({ width: ancho, height: 700 });
    await page.goto('/perfumes/');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    const foco = page.locator('main :focus');
    await expect(foco).toHaveText('Inicio');
    const cabecera = await page.locator('header').boundingBox();
    const caja = await foco.boundingBox();
    expect(caja!.y, `${ancho}px`).toBeGreaterThanOrEqual(cabecera!.y + cabecera!.height);
  }
});

test('el separador de las migas no se lee en voz alta', async ({ page }) => {
  await page.goto('/perfumes/');
  const contenido = await page
    .locator('main nav li')
    .nth(1)
    .evaluate((li) => getComputedStyle(li, '::before').content);
  expect(contenido).toBe('"/" / ""');
});

test('solo precarga las variantes de Cormorant que se ven al entrar', async ({ page }) => {
  await page.goto('/perfumes/');
  await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(3);
});
