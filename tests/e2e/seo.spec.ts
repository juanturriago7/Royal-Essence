import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { ProductoFuente } from '../../src/lib/esquemas';
import { marcasDe } from '../../src/lib/productos';

const sitio = 'http://localhost:4321';
const productos = JSON.parse(
  readFileSync('src/content/productos.json', 'utf8'),
) as ProductoFuente[];
const rutas = [
  '/',
  '/perfumes/',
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

const tipos: [string, string[]][] = [
  ['/', ['Store']],
  ['/perfumes/', ['BreadcrumbList']],
  ['/marcas/lattafa/', ['BreadcrumbList']],
  ['/perfumes/lattafa-khamrah/', ['BreadcrumbList', 'Product']],
];
for (const [ruta, esperados] of tipos) {
  test(`JSON-LD de ${ruta}`, async ({ page }) => {
    await page.goto(ruta);
    const bloques = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(bloques.map((b) => JSON.parse(b)['@type'] as string).sort()).toEqual(esperados);
  });
}

test('robots.txt permite rastrear y anuncia el sitemap', async ({ request }) => {
  const texto = await (await request.get('/robots.txt')).text();
  expect(texto).toContain(`Sitemap: ${sitio}/sitemap-index.xml`);
  expect(texto).not.toMatch(/^Disallow: \//m);
});
