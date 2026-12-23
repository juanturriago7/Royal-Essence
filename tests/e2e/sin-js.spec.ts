import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { formatearPrecio, textoPrecio } from '../../src/lib/precios';
import { altFoto, marcasDe } from '../../src/lib/productos';
import { productos } from './catalogo';

test('todas las fichas muestran nombre, precio, descripción e imagen', async ({
  page,
  request,
}) => {
  test.setTimeout(300_000);
  for (const p of productos) {
    await test.step(p.slug, async () => {
      expect((await page.goto(`/perfumes/${p.slug}/`))?.status()).toBe(200);
      const ficha = page.locator('main');
      await expect(ficha.getByRole('heading', { level: 1 })).toHaveText(p.nombre);
      await expect(ficha.getByText(p.descripcion, { exact: true })).toBeVisible();
      for (const v of p.variantes) {
        const precio = v.precio === null ? 'Precio por confirmar' : formatearPrecio(v.precio);
        await expect(ficha.getByText(precio).first()).toBeVisible();
      }
      const imagen = ficha.getByRole('img', { name: altFoto(p), exact: true });
      await expect(imagen).toBeVisible();
      const respuesta = await request.get((await imagen.getAttribute('src')) ?? '');
      expect(respuesta.headers()['content-type']).toMatch(/^image\//);
    });
  }
});

test('el catálogo enlaza todos los productos', async ({ page }) => {
  await page.goto('/perfumes/');
  await expect(page.locator('[data-producto]')).toHaveCount(productos.length);
  for (const p of productos) {
    await expect(page.locator(`[data-producto] a[href="/perfumes/${p.slug}/"]`)).toHaveCount(1);
  }
});

test('cada marca lista solo sus productos', async ({ page }) => {
  for (const m of marcasDe(productos)) {
    expect((await page.goto(`/marcas/${m.slug}/`))?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(m.nombre);
    await expect(page.locator('[data-producto]')).toHaveCount(m.total);
  }
});

test('el catálogo no muestra controles que necesitan JavaScript', async ({ page }) => {
  await page.goto('/perfumes/?genero=Mujer');
  await expect(page.locator('[data-js]')).not.toHaveCount(0);
  for (const control of await page.locator('[data-js]').all()) await expect(control).toBeHidden();
  await expect(page.locator('[data-producto]:visible')).toHaveCount(productos.length);
});

test('sin JavaScript no hay bolsa ni favoritos, y el menú funciona', async ({ page }) => {
  for (const ruta of ['/perfumes/', `/perfumes/${productos[0]!.slug}/`]) {
    await page.goto(ruta);
    await expect(page.getByRole('button', { name: /Agregar|Favorito|Bolsa/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Favoritos' })).toHaveCount(0);
    await expect(page.locator('dialog')).toBeHidden();
  }
  await page.getByRole('button', { name: 'Menú' }).click();
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Catálogo' })
    .click();
  await expect(page).toHaveURL('/perfumes/');
});

test('sin JavaScript el carrusel muestra el primer perfume y se desplaza solo', async ({
  page,
}) => {
  const { portada } = JSON.parse(readFileSync('src/config/carrusel.json', 'utf8'));
  const primero = productos.find((p) => p.slug === portada)!;
  await page.goto('/');
  const diapositiva = page.locator(`[data-diapositiva="${portada}"]`);
  await expect(diapositiva.getByText(primero.nombre, { exact: true })).toBeInViewport();
  await expect(
    diapositiva.getByText(textoPrecio(primero.variantes), { exact: true }),
  ).toBeInViewport();
  await expect(page.locator('[data-entrada]')).toBeHidden();
  await expect(page.getByRole('button', { name: /Perfume (siguiente|anterior)/ })).toHaveCount(0);

  const lista = page.locator('[data-hero] [data-lista]');
  const segunda = page.locator('[data-diapositiva]').nth(1);
  await expect(segunda.locator('[data-nombre]')).not.toBeInViewport();
  await lista.hover();
  await page.mouse.wheel(390, 0);
  await expect(segunda.locator('[data-nombre]')).toBeInViewport();
  await lista.evaluate((el) => (el.scrollLeft = 0));

  // A real click: nothing covers the page.
  await diapositiva.getByRole('link', { name: 'Ver detalles' }).click();
  await expect(page).toHaveURL(`/perfumes/${portada}/`);
});

test('sin JavaScript se leen las condiciones y los legales, sin avisos de cookies', async ({
  page,
}) => {
  await page.goto(`/perfumes/${productos[0]!.slug}/`);
  await expect(page.locator('[data-condiciones]')).toBeVisible();
  for (const [ruta, titulo] of [
    ['/privacidad/', 'Privacidad'],
    ['/terminos/', 'Términos'],
    ['/envios-y-cambios/', 'Envíos y cambios'],
  ]) {
    await page.goto(ruta!);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(titulo!);
    await expect(page.locator('main h2').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /cookies|Aceptar|Rechazar/i })).toHaveCount(0);
  }
});
