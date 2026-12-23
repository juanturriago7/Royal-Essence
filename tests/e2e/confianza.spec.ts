import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { productos } from './catalogo';

const leer = (ruta: string) => JSON.parse(readFileSync(ruta, 'utf8'));
const { condiciones } = leer('src/config/tienda.json');
const legal = leer('src/config/legal.json');
const PENDIENTE = 'Por confirmar';

const FICHA = [
  ['Envío', condiciones.envios],
  ['Cambios', condiciones.cambios],
  ['Garantía', condiciones.garantia],
  ['Medios de pago', condiciones.pagos],
].map(([nombre, valor]) => [nombre, valor ?? `${PENDIENTE} con el asesor`]);

const VENDEDOR = ['razonSocial', 'nit', 'direccion', 'correo', 'telefono'];
const LEGALES = [
  {
    ruta: '/privacidad/',
    titulo: 'Privacidad',
    campos: [...VENDEDOR, 'finalidades', 'derechos'],
    politicas: [],
  },
  {
    ruta: '/terminos/',
    titulo: 'Términos',
    campos: [...VENDEDOR, 'leyAplicable'],
    politicas: ['pagos', 'garantia'],
  },
  {
    ruta: '/envios-y-cambios/',
    titulo: 'Envíos y cambios',
    campos: [],
    politicas: ['envios', 'cambios', 'garantia'],
  },
];

test('cada ficha muestra precio y condiciones', async ({ page }) => {
  await page.goto(`/perfumes/${productos[0]!.slug}/`);
  const bloque = page.locator('[data-condiciones]');
  for (const [nombre] of FICHA)
    await expect(bloque.getByText(nombre!, { exact: true })).toBeVisible();
  await expect(bloque.getByRole('link', { name: /envíos y cambios/i })).toHaveAttribute(
    'href',
    '/envios-y-cambios/',
  );

  const fichas = await page.evaluate(
    (slugs) =>
      Promise.all(
        slugs.map(async (slug) => {
          const html = await (await fetch(`/perfumes/${slug}/`)).text();
          const doc = new DOMParser().parseFromString(html, 'text/html');
          return {
            slug,
            precio: doc.querySelector('.precio')?.textContent?.trim() ?? '',
            filas: [...doc.querySelectorAll('[data-condiciones] dl > div')].map((fila) =>
              ['dt', 'dd'].map((e) => fila.querySelector(e)!.textContent!.trim()),
            ),
          };
        }),
      ),
    productos.map((p) => p.slug),
  );
  expect(fichas).toHaveLength(productos.length);
  for (const ficha of fichas) {
    expect(ficha.precio, ficha.slug).toMatch(/\$|por confirmar/i);
    expect(ficha.filas, ficha.slug).toEqual(FICHA);
  }
});

for (const { ruta, titulo, campos, politicas } of LEGALES) {
  test(`${ruta} es un borrador enlazado, sin inventar datos`, async ({ page, request }) => {
    await page.goto('/');
    await page.locator('footer').getByRole('link', { name: titulo, exact: true }).click();
    await expect(page).toHaveURL(ruta);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(titulo);
    await expect(page.getByRole('navigation', { name: 'Ruta de navegación' })).toBeVisible();

    const main = page.locator('main');
    await expect(main.getByText('Borrador pendiente de revisión')).toBeVisible({
      visible: !legal.aprobado,
    });
    const valores = [
      ...campos.map((c) => [c, legal[c]]),
      ...politicas.map((c) => [c, condiciones[c]]),
    ];
    for (const [campo, valor] of valores) {
      // An unconfirmed shipping policy is listed as cost, coverage and times.
      const nombres = campo === 'envios' && !valor ? ['costo', 'cobertura', 'tiempos'] : [campo];
      for (const nombre of nombres) {
        await expect(main.locator(`[data-campo="${nombre}"]`)).toContainText(valor ?? PENDIENTE);
      }
    }
    // An approved page may not leave anything to be confirmed.
    if (legal.aprobado) await expect(main).not.toContainText(PENDIENTE);
    if (!legal.aprobado) {
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
      await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
      const sitemap = await (await request.get('/sitemap-0.xml')).text();
      expect(sitemap).not.toContain(ruta);
    }
  });

  test(`${ruta} es accesible y no desborda`, async ({ page }) => {
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(ruta);
      const sobra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sobra, `${width}px`).toBeLessThanOrEqual(0);
    }
    const { violations } = await new AxeBuilder({ page }).analyze();
    const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(graves.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
}

test('privacidad dice que el pedido viaja al abrir el enlace', async ({ page }) => {
  await page.goto('/privacidad/');
  await expect(page.locator('main')).toContainText('aunque no envíes el mensaje');
});
