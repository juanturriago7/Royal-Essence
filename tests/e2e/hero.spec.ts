import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { comprable } from '../../src/lib/bolsa';
import { textoPrecio } from '../../src/lib/precios';
import { productos } from './catalogo';

const leer = (ruta: string) => JSON.parse(readFileSync(ruta, 'utf8'));
const carrusel = leer('src/config/carrusel.json') as {
  portada: string;
  productos: Record<string, unknown>;
};
const orden = [
  carrusel.portada,
  ...Object.keys(carrusel.productos).filter((s) => s !== carrusel.portada),
];
const del = (slug: string) => productos.find((p) => p.slug === slug)!;
const total = orden.length;
const dos = (n: number) => String(n).padStart(2, '0');

const hero = (page: Page) => page.locator('[data-hero]');
const lista = (page: Page) => hero(page).locator('[data-lista]');
const diapositiva = (page: Page, i: number) =>
  hero(page).locator(`[data-diapositiva="${orden[i]}"]`);
const siguiente = (page: Page) => page.getByRole('button', { name: 'Perfume siguiente' });
const anterior = (page: Page) => page.getByRole('button', { name: 'Perfume anterior' });
const contador = (page: Page) => hero(page).locator('[data-contador-carrusel]');

// Distance from the centre of the slide to the centre of the carousel.
const descentrado = (page: Page, i: number) =>
  diapositiva(page, i).evaluate((el) => {
    const marco = el.parentElement!.getBoundingClientRect();
    const caja = el.getBoundingClientRect();
    return Math.abs(caja.left + caja.width / 2 - (marco.left + marco.width / 2));
  });

async function esActiva(page: Page, i: number) {
  await expect(contador(page)).toHaveText(`${dos(i + 1)} / ${dos(total)}`);
  await expect(diapositiva(page, i)).toHaveAttribute('aria-current', 'true');
  await expect(hero(page).locator('[aria-current="true"]')).toHaveCount(1);
  const p = del(orden[i]!);
  const activa = diapositiva(page, i);
  await expect(activa.getByText(p.nombre, { exact: true })).toBeVisible();
  await expect(activa.getByText(textoPrecio(p.variantes), { exact: true })).toBeVisible();
  await expect(activa.getByRole('link', { name: 'Ver detalles' })).toHaveAttribute(
    'href',
    `/perfumes/${p.slug}/`,
  );
  await expect.poll(() => descentrado(page, i)).toBeLessThan(2);
  for (const vecina of [i - 1, i + 1].filter((v) => v >= 0 && v < total)) {
    await expect(diapositiva(page, vecina).locator('[data-nombre]')).toBeHidden();
  }
}

test('las diapositivas son las del carrusel, con la portada primero', async ({ page }) => {
  await page.goto('/');
  const slugs = await hero(page)
    .locator('[data-diapositiva]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-diapositiva')));
  expect(slugs).toEqual(orden);
  for (const [i, slug] of orden.entries()) {
    expect(del(slug), slug).toBeDefined();
    await expect(diapositiva(page, i).locator(`a[href="/perfumes/${slug}/"]`)).not.toHaveCount(0);
  }
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(hero(page).locator('h1')).toBeVisible();
  await expect(hero(page).getByRole('link', { name: 'Explorar perfumes' })).toHaveAttribute(
    'href',
    '/perfumes/',
  );
  await expect(hero(page).getByRole('link', { name: 'Encontrar mi fragancia' })).toHaveAttribute(
    'href',
    '/encuentra-tu-aroma/',
  );
});

test('el frasco vecino se asoma junto al activo', async ({ page }) => {
  await page.goto('/');
  await esActiva(page, 0);
  await expect(diapositiva(page, 1).locator('img')).toBeInViewport();
  if (page.viewportSize()!.width > 700) {
    await expect(diapositiva(page, 2).locator('img')).toBeInViewport({ ratio: 1 });
  }
});

test('las flechas cambian el perfume y se detienen en los extremos', async ({ page }) => {
  await page.goto('/');
  await esActiva(page, 0);
  await expect(anterior(page)).toBeDisabled();
  await siguiente(page).click();
  await esActiva(page, 1);
  await siguiente(page).click();
  await esActiva(page, 2);
  await anterior(page).click();
  await esActiva(page, 1);
  for (let i = 2; i < total; i++) await siguiente(page).click();
  await esActiva(page, total - 1);
  await expect(siguiente(page)).toBeDisabled();
  await expect(anterior(page)).toBeFocused();
});

test('las teclas de flecha cambian el perfume sin perder el foco', async ({ page }) => {
  await page.goto('/');
  await esActiva(page, 0);
  await lista(page).focus();
  await page.keyboard.press('ArrowRight');
  await esActiva(page, 1);
  await page.keyboard.press('ArrowRight');
  await esActiva(page, 2);
  await page.keyboard.press('ArrowLeft');
  await esActiva(page, 1);

  await diapositiva(page, 1).getByRole('link', { name: 'Ver detalles' }).focus();
  await page.keyboard.press('ArrowRight');
  await esActiva(page, 2);
  await expect(lista(page)).toBeFocused();
});

test('arrastrar con el ratón mueve el carrusel sin abrir el enlace', async ({ page }) => {
  await page.goto('/');
  await esActiva(page, 0);
  const caja = (await diapositiva(page, 0).locator('[data-foto]').boundingBox())!;
  const x = caja.x + caja.width / 2;
  const y = caja.y + caja.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - caja.width * 0.9, y, { steps: 8 });
  await page.mouse.up();
  await esActiva(page, 1);
  await expect(page).toHaveURL('/');

  const activa = (await diapositiva(page, 1).locator('[data-foto]').boundingBox())!;
  await page.mouse.click(activa.x + activa.width / 2, activa.y + activa.height / 2);
  await expect(page).toHaveURL(`/perfumes/${orden[1]}/`);
});

test.describe('con pantalla táctil', () => {
  test.use({ hasTouch: true });

  // Raw touch events, so the browser decides what scrolls.
  async function deslizar(page: Page, dx: number, dy: number) {
    const caja = (await lista(page).boundingBox())!;
    const x = caja.x + caja.width / 2;
    const y = caja.y + caja.height / 2;
    const sesion = await page.context().newCDPSession(page);
    const punto = (i: number) => [{ x: x + (dx * i) / 10, y: y + (dy * i) / 10 }];
    await sesion.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: punto(0) });
    for (let i = 1; i <= 10; i++) {
      await sesion.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: punto(i) });
    }
    await sesion.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  test('deslizar en vertical sobre el carrusel desplaza la página', async ({ page }) => {
    await page.goto('/');
    await esActiva(page, 0);
    await deslizar(page, 0, -300);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
    await esActiva(page, 0);
  });

  test('deslizar en horizontal cambia el perfume', async ({ page }) => {
    await page.goto('/');
    await esActiva(page, 0);
    await deslizar(page, -150, 0);
    await expect(diapositiva(page, 0)).not.toHaveAttribute('aria-current', 'true');
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await expect(page).toHaveURL('/');
  });
});

test('solo la diapositiva activa se alcanza con Tab', async ({ page }) => {
  await page.goto('/');
  await siguiente(page).click();
  await esActiva(page, 1);
  await lista(page).focus();
  const visitadas = new Set<string>();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    const slug = await page.evaluate(
      () =>
        document.activeElement?.closest('[data-diapositiva]')?.getAttribute('data-diapositiva') ??
        null,
    );
    if (slug) visitadas.add(slug);
  }
  expect([...visitadas]).toEqual([orden[1]]);
});

test('«Agregar» añade el perfume activo', async ({ page }) => {
  await page.goto('/');
  await siguiente(page).click();
  await esActiva(page, 1);
  const p = del(orden[1]!);
  expect(p.variantes).toHaveLength(1);
  expect(comprable(p.variantes[0]!)).toBe(true);
  await diapositiva(page, 1).getByRole('button', { name: 'Agregar a la bolsa' }).click();
  await expect(page.getByRole('button', { name: 'Bolsa, 1 producto' })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('re:bolsa') ?? '{}'))).toEqual({
    [p.variantes[0]!.sku]: 1,
  });
});

test('solo la primera imagen del carrusel tiene prioridad', async ({ page }) => {
  await page.goto('/');
  const fotos = hero(page).locator('[data-diapositiva] img');
  await expect(fotos).toHaveCount(total);
  await expect(fotos.first()).toHaveAttribute('loading', 'eager');
  await expect(fotos.first()).toHaveAttribute('fetchpriority', 'high');
  for (const foto of (await fotos.all()).slice(1)) {
    await expect(foto).toHaveAttribute('loading', 'lazy');
    await expect(foto).not.toHaveAttribute('fetchpriority', 'high');
  }
});

test('no hay desborde horizontal a 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/');
  await esActiva(page, 0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
});

test('a 390 × 844 el frasco, el precio y «Agregar» caben en la primera pantalla', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await esActiva(page, 0);
  const activa = diapositiva(page, 0);
  for (const parte of [
    activa.locator('img'),
    activa.getByText(textoPrecio(del(orden[0]!).variantes), { exact: true }),
    activa.getByRole('button', { name: 'Agregar a la bolsa' }),
  ]) {
    await expect(parte).toBeInViewport({ ratio: 1 });
  }
});

test('con movimiento reducido no hay entrada y el cambio es instantáneo', async ({ page }) => {
  await page.goto('/');
  await esActiva(page, 0);
  await expect(page.locator('[data-entrada]')).toBeHidden();
  expect(await page.locator('html').getAttribute('class')).not.toMatch(/\bentrada\b/);
  // Measured in the same task as the click: a smooth scroll would still be at the start.
  const movido = await siguiente(page).evaluate((boton: HTMLElement) => {
    const riel = document.querySelector('[data-hero] [data-lista]')!;
    boton.click();
    return riel.scrollLeft;
  });
  expect(movido).toBeGreaterThan(50);
  await esActiva(page, 1);
});

test.describe('entrada', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  // Records when the overlay's animation starts, however slow the machine is.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      document.addEventListener(
        'animationstart',
        (e) => {
          if (e.target instanceof HTMLElement && e.target.matches('[data-entrada]')) {
            (window as { inicioEntrada?: number }).inicioEntrada ??= performance.now();
          }
        },
        true,
      );
    });
  });

  const inicio = (page: Page) =>
    page.evaluate(() => (window as { inicioEntrada?: number }).inicioEntrada ?? null);
  const entrada = (page: Page) => page.locator('[data-entrada]');

  async function seMuestraYSeVa(page: Page) {
    await expect.poll(() => inicio(page)).not.toBeNull();
    await page.waitForFunction(
      () => performance.now() - (window as { inicioEntrada?: number }).inicioEntrada! >= 2000,
    );
    expect(await entrada(page).isVisible()).toBe(false);
  }

  test('se muestra en la primera visita, dura menos de 2 s y no se repite', async ({ page }) => {
    await page.goto('/');
    await seMuestraYSeVa(page);
    await expect(entrada(page)).toHaveAttribute('aria-hidden', 'true');
    expect(await page.evaluate(() => localStorage.getItem('re:entrada'))).not.toBeNull();
    await page.reload();
    await expect(entrada(page)).toBeHidden();
    expect(await inicio(page)).toBeNull();
  });

  test('la página acepta clics mientras la entrada está encima', async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => inicio(page)).not.toBeNull();
    await expect(entrada(page)).toHaveCSS('pointer-events', 'none');
    await hero(page).getByRole('link', { name: 'Explorar perfumes' }).click({ timeout: 1000 });
    await expect(page).toHaveURL('/perfumes/');
  });

  test('una tecla la quita', async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => inicio(page)).not.toBeNull();
    await page.keyboard.press('Shift');
    await expect(entrada(page)).toBeHidden({ timeout: 100 });
  });

  test('con localStorage bloqueado también se va', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('blocked', 'SecurityError');
        },
      });
    });
    await page.goto('/');
    await seMuestraYSeVa(page);
    await hero(page).getByRole('link', { name: 'Explorar perfumes' }).click();
    await expect(page).toHaveURL('/perfumes/');
  });

  test('no aparece en el catálogo', async ({ page }) => {
    await page.goto('/perfumes/');
    await expect(entrada(page)).toHaveCount(0);
    expect(await page.locator('html').getAttribute('class')).not.toMatch(/\bentrada\b/);
  });
});
