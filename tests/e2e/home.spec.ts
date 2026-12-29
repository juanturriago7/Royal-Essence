import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Promocion } from '../../src/lib/esquemas';
import { normalizar } from '../../src/lib/normalizar';
import { beneficio } from '../../src/lib/promociones';
import { productos } from './catalogo';

const leer = (ruta: string) => JSON.parse(readFileSync(ruta, 'utf8'));
const tienda = leer('src/config/tienda.json');
const contenido = leer('src/config/contenido.json');
const preguntas = leer('src/config/preguntas.json') as { pregunta: string; respuesta: string }[];
const promociones = leer('src/content/promociones.json') as Promocion[];
const AROMA = '/encuentra-tu-aroma/';
const MOMENTOS = [
  ['salida', 'notasSalida'],
  ['corazon', 'notasCorazon'],
  ['fondo', 'notasFondo'],
] as const;

async function sinFallos(page: Page) {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(graves.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
}

test('las secciones van en orden y no hay ofertas ni reseñas sin aprobar', async ({ page }) => {
  await page.goto('/');
  const orden = await page
    .locator('main [data-hero], main section[id]')
    .evaluateAll((els) => els.map((el) => el.id || 'hero'));
  const ofertas = promociones.some((p) => p.aprobada) ? ['ofertas'] : [];
  expect(orden).toEqual([
    'hero',
    'destacados',
    'recomendador',
    ...ofertas,
    'confianza',
    'preguntas',
    'contacto',
  ]);
  await expect(page.locator('main')).not.toContainText(/reseñas|opiniones/i);
});

test('cada oferta aprobada dice qué ofrece', async ({ page }) => {
  const aprobadas = promociones.filter((p) => p.aprobada);
  test.skip(aprobadas.length === 0, 'No promotion is approved');
  await page.goto('/');
  const tarjetas = page.locator('#ofertas [data-promo]');
  await expect(tarjetas).toHaveCount(aprobadas.length);
  for (const p of aprobadas) {
    const tarjeta = tarjetas.filter({ has: page.locator('h3', { hasText: p.titulo }) });
    await expect(tarjeta).toContainText(beneficio(p));
  }
});

test('ocho destacados y enlace a todo el catálogo', async ({ page }) => {
  await page.goto('/');
  const seccion = page.locator('#destacados');
  await expect(seccion.locator('[data-producto]')).toHaveCount(
    Math.min(8, productos.filter((p) => p.destacado).length),
  );
  await expect(
    seccion.getByRole('link', { name: `Ver los ${productos.length} perfumes` }),
  ).toHaveAttribute('href', '/perfumes/');
});

test('el recomendador de la home solo pide su script al acercarse', async ({ page }) => {
  const pedidos: string[] = [];
  page.on('request', (r) => {
    if (/Recomendador[^/]*\.js/.test(r.url())) pedidos.push(r.url());
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(pedidos).toEqual([]);
  const seccion = page.locator('#recomendador');
  const primera = seccion.locator('.Recomendador-opcion').first();
  await expect(primera).toBeDisabled();
  await primera.scrollIntoViewIfNeeded();
  await expect(primera).toBeEnabled();
  expect(pedidos.length).toBeGreaterThan(0);
  for (const nombre of ['Sorpréndeme', 'Para todo', 'Sin límite']) {
    await seccion.getByText(nombre, { exact: true }).click();
  }
  await expect(seccion.locator('.Recomendador-resultado')).toHaveCount(3);
});

async function abrirConTeclado(page: Page) {
  await page.goto('/');
  const items = page.locator('#preguntas details');
  await expect(items).toHaveCount(preguntas.length);
  for (const [i, { pregunta, respuesta }] of preguntas.entries()) {
    const item = items.nth(i);
    const texto = item.getByText(respuesta.replace('{direccion}', tienda.direccion.calle), {
      exact: false,
    });
    await expect(item.locator('summary')).toHaveText(pregunta);
    await expect(texto).toBeHidden();
    await item.locator('summary').focus();
    await page.keyboard.press('Enter');
    if (!respuesta.includes('{direccion}')) await expect(texto).toBeVisible();
    else await expect(item).toContainText(tienda.direccion.calle);
    await expect(item).toHaveAttribute('open', '');
  }
}

test('las preguntas se abren con el teclado', async ({ page }) => {
  await abrirConTeclado(page);
});

test.describe('sin JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('las preguntas se abren y el recomendador enlaza al catálogo', async ({ page }) => {
    await abrirConTeclado(page);
    await expect(page.locator('.Recomendador')).toBeHidden();
    await expect(page.locator('#recomendador')).toContainText(
      'El recomendador necesita JavaScript',
      { useInnerText: true },
    );
  });
});

test('confianza y contacto dicen solo lo que se sabe', async ({ page }) => {
  await page.goto('/');
  const confianza = page.locator('#confianza');
  await expect(confianza).toContainText(contenido['nosotros.texto']);
  await expect(confianza).toContainText(
    tienda.contacto.horario ?? 'Escríbenos para confirmar el horario',
  );
  await expect(confianza).toContainText(
    tienda.condiciones.envios ??
      'Nos dices tu ciudad al pedir y un asesor te confirma el costo y el tiempo',
  );
  const { calle, ciudad, pais } = tienda.direccion;
  await expect(confianza.getByRole('link', { name: 'Cómo llegar' })).toHaveAttribute(
    'href',
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${calle}, ${ciudad}, ${pais}`)}`,
  );
  await expect(page.locator('iframe')).toHaveCount(0);

  const contacto = page.locator('#contacto');
  const wa = contacto.getByRole('link', { name: 'Hablar con un asesor' });
  const url = new URL((await wa.getAttribute('href'))!);
  expect(url.hostname + url.pathname).toBe(`wa.me/${tienda.whatsapp.numero}`);
  expect(url.searchParams.get('text')).toBe(tienda.whatsapp.saludoAsesoria);
  for (const href of [
    `mailto:${tienda.contacto.correo}`,
    `https://www.instagram.com/${tienda.contacto.instagram}/`,
    `https://www.tiktok.com/@${tienda.contacto.tiktok}`,
  ]) {
    await expect(contacto.locator(`a[href="${href}"]`)).toBeVisible();
  }
  await expect(page.locator('main form')).toHaveCount(0);
});

test('la anatomía solo está en la ficha de su producto', async ({ page }) => {
  const otro = productos.find((p) => p.slug !== tienda.anatomia)!;
  for (const ruta of ['/', `/perfumes/${otro.slug}/`]) {
    await page.goto(ruta);
    await expect(page.locator('[data-anatomia]')).toHaveCount(0);
  }
  await page.goto(`/perfumes/${tienda.anatomia}/`);
  const anatomia = page.locator('[data-anatomia]');
  await expect(anatomia.getByRole('heading', { level: 2 })).toContainText('pieza');
  await expect(anatomia.getByRole('listitem')).toHaveCount(3);
  for (const parte of ['tapa', 'escudo', 'frasco']) {
    await expect(anatomia).toContainText(contenido[`anatomia.${parte}.nombre`]);
    await expect(anatomia).toContainText(contenido[`anatomia.${parte}.texto`]);
  }
  await sinFallos(page);
});

test('las notas caben en una pantalla y sus perfumes las tienen', async ({ page }) => {
  await page.goto(AROMA);
  const notas = page.locator('#notas');
  await expect(notas).toContainText('Un ejemplo de cada momento');
  for (const [momento, campo] of MOMENTOS) {
    const nota = contenido[`notas.${momento}.nombre`] as string;
    const bloque = notas.locator(`[data-momento="${momento}"]`);
    await expect(bloque.getByRole('heading', { name: nota })).toBeVisible();
    const tienen = productos.filter((p) =>
      p[campo].some((n) => normalizar(n) === normalizar(nota)),
    );
    const enlaces = bloque.getByRole('link');
    await expect(enlaces).toHaveCount(Math.min(3, tienen.length));
    for (const enlace of await enlaces.all()) {
      const href = await enlace.getAttribute('href');
      expect(tienen.map((p) => `/perfumes/${p.slug}/`)).toContain(href);
      expect((await enlace.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  }
  expect((await notas.boundingBox())!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await sinFallos(page);
});

test('la ficha de Supremacy no le atribuye las notas de ejemplo', async ({ page }) => {
  await page.goto(`/perfumes/${tienda.anatomia}/`);
  await expect(page.locator('main')).not.toContainText(/bergamota|flor de azahar|vetiver/i);
});

test('la home es accesible y no se desborda', async ({ page }) => {
  await page.goto('/');
  await page.locator('#recomendador .Recomendador-opcion').first().scrollIntoViewIfNeeded();
  for (const ancho of [page.viewportSize()!.width, 320]) {
    await page.setViewportSize({ width: ancho, height: 800 });
    await sinFallos(page);
  }
});

test('el primer frasco declara el ancho con que se ve', async ({ page }) => {
  await page.goto('/');
  // With width descriptors, naturalWidth is the image divided by the density "sizes" implies.
  const [declarado, visto] = await page
    .locator('[data-diapositiva] [data-foto] img')
    .first()
    .evaluate((img: HTMLImageElement) => [img.naturalWidth, img.offsetWidth]);
  expect(Math.abs(declarado! - visto!)).toBeLessThanOrEqual(2);
});

test('la fila WhatsApp del contacto abre el chat de asesoría', async ({ page }) => {
  await page.goto('/');
  const fila = page.locator('#contacto dl div', {
    has: page.getByText('WhatsApp', { exact: true }),
  });
  const url = new URL((await fila.getByRole('link').getAttribute('href'))!);
  expect(url.origin + url.pathname).toBe(`https://wa.me/${tienda.whatsapp.numero}`);
  expect(url.searchParams.get('text')).toBe(tienda.whatsapp.saludoAsesoria);
});

test('no hay boletín ni su formulario', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body')).not.toContainText(/bolet[ií]n|newsletter/i);
  await expect(page.locator('input[type="email"]')).toHaveCount(0);
  await expect(page.locator('main form, footer form')).toHaveCount(0);
});
