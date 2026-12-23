import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { altFoto, marcasDe, slugMarca } from '../../src/lib/productos';
import { conPrecio, productos, sinPrecio } from './catalogo';

const sitio = 'http://localhost:4321';
const legal = JSON.parse(readFileSync('src/config/legal.json', 'utf8'));
const rutas = [
  ...(legal.aprobado ? ['/privacidad/', '/terminos/', '/envios-y-cambios/'] : []),
  '/',
  '/perfumes/',
  '/encuentra-tu-aroma/',
  ...productos.map((p) => `/perfumes/${p.slug}/`),
  ...marcasDe(productos).map((m) => `/marcas/${m.slug}/`),
];

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'escritorio', 'The HTML is the same at every width');
});

test('el sitemap contiene exactamente las rutas públicas', async ({ request }) => {
  const xml = await (await request.get('/sitemap-0.xml')).text();
  const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  expect(locs.sort()).toEqual(rutas.map((r) => sitio + r).sort());
});

test('cada página tiene metadatos propios y completos', async ({ page, request }) => {
  test.setTimeout(300_000);
  const titulos = new Set<string>();
  const descripciones = new Set<string>();
  for (const ruta of rutas) {
    await test.step(ruta, async () => {
      await page.goto(ruta, { waitUntil: 'domcontentloaded' });
      const meta = (s: string) => page.locator(s).getAttribute('content');
      titulos.add(await page.title());
      descripciones.add((await meta('meta[name="description"]')) ?? '');
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', sitio + ruta);
      expect(await meta('meta[property="og:url"]')).toBe(sitio + ruta);
      expect(await meta('meta[property="og:title"]')).toBe(await page.title());
      const imagen = (await meta('meta[property="og:image"]')) ?? '';
      expect(imagen.startsWith(`${sitio}/`)).toBe(true);
      expect((await request.get(imagen)).headers()['content-type']).toBe('image/jpeg');
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    });
  }
  expect(titulos.size).toBe(rutas.length);
  expect(descripciones.size).toBe(rutas.length);
  expect(descripciones.has('')).toBe(false);
});

async function jsonLd(page: Page) {
  const bloques = await page.locator('script[type="application/ld+json"]').allTextContents();
  return bloques.map((b) => JSON.parse(b) as Record<string, unknown>);
}

const tipos: [string, string[]][] = [
  ['/', ['Store']],
  ['/perfumes/', ['BreadcrumbList']],
  ['/encuentra-tu-aroma/', ['BreadcrumbList']],
  [`/marcas/${slugMarca(productos[0]!.marca)}/`, ['BreadcrumbList']],
];
if (conPrecio) tipos.push([`/perfumes/${conPrecio.slug}/`, ['BreadcrumbList', 'Product']]);
// Google requires offers in a Product, so an unpriced one has none.
if (sinPrecio) tipos.push([`/perfumes/${sinPrecio.slug}/`, ['BreadcrumbList']]);
for (const [ruta, esperados] of tipos) {
  test(`JSON-LD de ${ruta}`, async ({ page }) => {
    await page.goto(ruta);
    expect((await jsonLd(page)).map((b) => b['@type']).sort()).toEqual(esperados);
  });
}

test('una foto pendiente no se publica como foto del producto', async ({ page }) => {
  const pendientes = productos.filter((p) => p.fotoPendiente);
  test.skip(pendientes.length === 0, 'No photo is pending');
  const og = page.locator('meta[property="og:image"]');
  await page.goto('/');
  const generica = await og.getAttribute('content');
  for (const p of pendientes) {
    await page.goto(`/perfumes/${p.slug}/`);
    await expect(og).toHaveAttribute('content', generica!);
    await expect(page.locator('main img')).toHaveAttribute('alt', altFoto(p));
    for (const datos of await jsonLd(page)) expect(datos).not.toHaveProperty('image');
  }
});

test('robots.txt permite rastrear y anuncia el sitemap', async ({ request }) => {
  const texto = await (await request.get('/robots.txt')).text();
  expect(texto).toContain(`Sitemap: ${sitio}/sitemap-index.xml`);
  expect(texto).not.toMatch(/^Disallow: \//m);
});
