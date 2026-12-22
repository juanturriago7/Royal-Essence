import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const rutas = [
  '/',
  '/perfumes/',
  '/perfumes/lattafa-khamrah/',
  '/perfumes/al-haramain-amber-oud/', // two sizes
  '/perfumes/lattafa-afeef/', // no price, sold out
  '/marcas/lattafa/',
];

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

test('la home muestra 8 destacados', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-producto]')).toHaveCount(8);
});

test('un producto sin precio lo dice y permite consultar', async ({ page }) => {
  await page.goto('/perfumes/lattafa-afeef/');
  const ficha = page.locator('main');
  await expect(ficha.getByText('Precio por confirmar').first()).toBeVisible();
  await expect(ficha.getByText('Agotado').first()).toBeVisible();
  const enlace = ficha.getByRole('link', { name: 'Preguntar por WhatsApp' });
  await expect(enlace).toHaveAttribute('href', /^https:\/\/wa\.me\/57\d{10}\?text=/);
});

test('el primer tabulador salta al contenido', async ({ page }) => {
  await page.goto('/perfumes/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
});

test('los controles principales miden 44 px o más', async ({ page }) => {
  await page.goto('/perfumes/lattafa-khamrah/');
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
  await page.goto('/perfumes/lattafa-khamrah/');
  const ficha = page.locator('main');
  await expect(ficha.getByText('Canela, Nuez moscada, Bergamota')).toBeVisible();
  await expect(ficha.getByText('Noche, Cita, Evento especial')).toBeVisible();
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
