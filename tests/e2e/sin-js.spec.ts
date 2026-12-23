import { expect, test } from '@playwright/test';
import { formatearPrecio } from '../../src/lib/precios';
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
