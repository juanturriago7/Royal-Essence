import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { comprable, type Linea } from '../../src/lib/bolsa';
import type { ProductoFuente, Promocion } from '../../src/lib/esquemas';
import { formatearPrecio } from '../../src/lib/precios';
import { costoEnvio } from '../../src/lib/envio';
import { altFoto, ordenar } from '../../src/lib/productos';
import { fechaBogota, mejorDescuento, vigentes } from '../../src/lib/promociones';
import { mensajePedido } from '../../src/lib/whatsapp';
import { productos } from './catalogo';

const leer = (ruta: string) => JSON.parse(readFileSync(ruta, 'utf8'));
const tienda = leer('src/config/tienda.json');
const marca = leer('src/config/marca.json');
const promociones = leer('src/content/promociones.json') as Promocion[];

// No test may reach WhatsApp: requests are aborted and counted.
const test = base.extend<{ sinWhatsapp: void }>({
  sinWhatsapp: [
    async ({ context }, use) => {
      let pedidos = 0;
      await context.route(/wa\.me|whatsapp\.com/, (ruta) => {
        pedidos++;
        return ruta.abort();
      });
      await use();
      expect(pedidos, 'peticiones a WhatsApp').toBe(0);
    },
    { auto: true },
  ],
});

const hoy = fechaBogota(new Date());
const envio = costoEnvio(tienda.direccion.ciudad, tienda.envios.tarifas);
const descuentoDe = (lineas: Linea[]) => mejorDescuento(lineas, promociones, hoy);

const ordenados = ordenar(productos);
const simples = ordenados.filter((p) => p.variantes.length === 1 && comprable(p.variantes[0]!));
const [uno, dos] = simples as [ProductoFuente, ProductoFuente];
const doble = ordenados.find((p) => p.variantes.filter(comprable).length > 1);
const sinPrecio = ordenados.find((p) => p.variantes.every((v) => v.precio === null));
const agotado = ordenados.find((p) => p.variantes.every((v) => v.disponible === false));

const sku = (p: ProductoFuente) => p.variantes.find(comprable)!.sku;
const precio = (p: ProductoFuente, n = 1) =>
  formatearPrecio(p.variantes.find(comprable)!.precio! * n);

function linea(p: ProductoFuente, cantidad = 1): Linea {
  const v = p.variantes.find(comprable)!;
  return {
    sku: v.sku,
    ref: v.ref,
    slug: p.slug,
    marca: p.marca,
    nombre: p.nombre,
    ml: v.ml,
    precio: v.precio!,
    cantidad,
    alt: altFoto(p),
    imagen: { src: '', ancho: 0, alto: 0 },
  };
}

const tarjeta = (page: Page, p: ProductoFuente) => page.locator(`[data-producto="${p.slug}"]`);
const agregar = (page: Page, p: ProductoFuente) =>
  tarjeta(page, p).getByRole('button', { name: `Agregar ${p.nombre} a la bolsa` });
const bolsa = (page: Page) => page.getByRole('dialog', { name: /Tu bolsa/ });
const botonBolsa = (page: Page) => page.getByRole('button', { name: /^Bolsa, \d+ productos?$/ });
const cerrar = (page: Page) => bolsa(page).getByRole('button', { name: 'Cerrar la bolsa' });
const finalizar = (page: Page) => bolsa(page).getByRole('link', { name: 'Finalizar por WhatsApp' });
const ciudad = (page: Page, nombre: string) => bolsa(page).getByRole('radio', { name: nombre });
const aviso = (page: Page) => page.getByRole('status').filter({ hasText: 'Agregado a tu bolsa' });
const lineaDe = (page: Page, p: ProductoFuente) => bolsa(page).locator(`[data-linea="${sku(p)}"]`);

async function mensaje(enlace: Locator) {
  return new URL((await enlace.getAttribute('href'))!).searchParams.get('text');
}

async function guardar(page: Page, valores: Record<string, unknown>) {
  await page.evaluate((v) => {
    for (const [clave, valor] of Object.entries(v)) {
      localStorage.setItem(clave, typeof valor === 'string' ? valor : JSON.stringify(valor));
    }
  }, valores);
  await page.reload();
}

async function abrirBolsa(page: Page) {
  await botonBolsa(page).click();
  await expect(bolsa(page)).toBeVisible();
}

async function sinDesborde(page: Page) {
  const sobra = await page.evaluate(() =>
    Math.max(
      ...[document.documentElement, ...document.querySelectorAll('dialog[open]')].map(
        (el) => el.scrollWidth - el.clientWidth,
      ),
    ),
  );
  expect(sobra).toBeLessThanOrEqual(0);
}

async function accesible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(graves.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
}

test('compra en tres toques a 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/perfumes/');

  await agregar(page, uno).click();
  await ciudad(page, tienda.direccion.ciudad).check();

  const enlace = finalizar(page);
  await expect(enlace).toHaveAttribute('target', '_blank');
  const url = new URL((await enlace.getAttribute('href'))!);
  expect(url.origin + url.pathname).toBe('https://wa.me/573014972811');
  expect(url.searchParams.get('text')).toBe(
    mensajePedido({
      saludo: tienda.whatsapp.saludo,
      cierre: tienda.whatsapp.cierre,
      marca: marca.nombre,
      lineas: [linea(uno)],
      descuento: descuentoDe([linea(uno)]),
      ciudad: tienda.direccion.ciudad,
      envio,
    }),
  );
  await expect(
    bolsa(page).getByText(
      envio === null
        ? 'Envío: por confirmar con el asesor'
        : `Envío: ${formatearPrecio(envio)} · Total:`,
    ),
  ).toBeVisible();

  // The third tap, without opening anything.
  await page.evaluate(() =>
    document.addEventListener('click', (e) => {
      if ((e.target as Element).closest('a[href^="https://wa.me"]')) e.preventDefault();
    }),
  );
  await enlace.click();
  await expect(lineaDe(page, uno)).toBeVisible();
});

test('otra ciudad se escribe y se conserva al recargar', async ({ page }) => {
  await page.goto('/perfumes/');
  await agregar(page, uno).click();
  await ciudad(page, 'Otra ciudad').check();
  const campo = bolsa(page).getByRole('textbox', { name: 'Escribe tu ciudad' });
  await campo.pressSequentially('  medellín ');
  await expect(campo).toHaveValue('  medellín ');
  expect(await mensaje(finalizar(page))).toContain('Ciudad: medellín\n');

  await page.reload();
  await expect(botonBolsa(page)).toHaveAccessibleName('Bolsa, 1 producto');
  await abrirBolsa(page);
  await expect(ciudad(page, 'Otra ciudad')).toBeChecked();
  await expect(campo).toHaveValue('  medellín ');
  expect(await mensaje(finalizar(page))).toContain('Ciudad: medellín\n');
});

test('sin ciudad no hay enlace y se pide elegirla', async ({ page }) => {
  await page.goto('/perfumes/');
  await agregar(page, uno).click();
  await expect(lineaDe(page, uno)).toBeVisible();
  await expect(finalizar(page)).toHaveCount(0);
  await bolsa(page).getByRole('button', { name: 'Finalizar por WhatsApp' }).click();
  await expect(bolsa(page).getByRole('alert')).toHaveText('Elige tu ciudad para continuar');
  await expect(ciudad(page, tienda.direccion.ciudad)).toBeFocused();

  await ciudad(page, 'Otra ciudad').check();
  await bolsa(page).getByRole('button', { name: 'Finalizar por WhatsApp' }).click();
  await expect(bolsa(page).getByRole('textbox', { name: 'Escribe tu ciudad' })).toBeFocused();
});

test('el segundo producto se anuncia sin abrir la bolsa', async ({ page }) => {
  await page.goto('/perfumes/');
  await agregar(page, uno).click();
  await cerrar(page).click();
  await expect(aviso(page)).toHaveCount(0);

  await agregar(page, dos).click();
  await expect(aviso(page)).toContainText(dos.nombre);
  await expect(bolsa(page)).toBeHidden();
  await expect(botonBolsa(page)).toHaveAccessibleName('Bolsa, 2 productos');
  await aviso(page).getByRole('button', { name: 'Ver bolsa' }).click();
  await expect(bolsa(page)).toBeVisible();
  await expect(aviso(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(botonBolsa(page)).toBeFocused();

  await agregar(page, dos).click();
  await expect(aviso(page)).toBeVisible();
  await expect(aviso(page)).toHaveCount(0, { timeout: 8000 });
});

test('cambiar cantidades, eliminar y vaciar', async ({ page }) => {
  await page.goto('/perfumes/');
  await guardar(page, { 're:bolsa': { [sku(uno)]: 1, [sku(dos)]: 1 } });
  await abrirBolsa(page);
  const subtotal = bolsa(page).locator('[data-subtotal]');
  const contador = page.locator('header [data-contador-bolsa]');
  const suma = (a: number, b: number) =>
    formatearPrecio(uno.variantes[0]!.precio! * a + dos.variantes[0]!.precio! * b);

  await lineaDe(page, uno)
    .getByRole('button', { name: /^Agregar otro/ })
    .click();
  await expect(lineaDe(page, uno).locator('[data-importe]')).toHaveText(precio(uno, 2));
  await expect(subtotal).toHaveText(suma(2, 1));
  await expect(contador).toHaveText('3');

  await lineaDe(page, uno)
    .getByRole('button', { name: /^Quitar uno/ })
    .click();
  await expect(subtotal).toHaveText(suma(1, 1));
  await expect(contador).toHaveText('2');
  await lineaDe(page, uno)
    .getByRole('button', { name: /^Quitar uno/ })
    .click();
  await expect(lineaDe(page, uno)).toHaveCount(0);
  await expect(subtotal).toHaveText(suma(0, 1));
  await expect(contador).toHaveText('1');
  await expect(bolsa(page).locator(':focus')).toHaveCount(1);

  await lineaDe(page, dos)
    .getByRole('button', { name: /^Eliminar/ })
    .click();
  await expect(bolsa(page).getByText('Tu bolsa está vacía')).toBeVisible();
  await expect(contador).toBeHidden();
  await expect(botonBolsa(page)).toHaveAccessibleName('Bolsa, 0 productos');

  await guardar(page, { 're:bolsa': { [sku(uno)]: 2, [sku(dos)]: 1 } });
  await abrirBolsa(page);
  await bolsa(page).getByRole('button', { name: 'Vaciar bolsa' }).click();
  await expect(bolsa(page).getByText('Tu bolsa está vacía')).toBeVisible();
  await expect(contador).toBeHidden();
});

test('lo guardado que no se puede pedir se descarta', async ({ page }) => {
  await page.goto('/perfumes/');
  await guardar(page, {
    're:bolsa': {
      [sku(uno)]: 1,
      'NO-EXISTE-100': 1,
      ...(sinPrecio && { [sinPrecio.variantes[0]!.sku]: 1 }),
      precio: 1,
    },
  });
  await abrirBolsa(page);
  await expect(bolsa(page).getByText(/Quitamos de tu bolsa/)).toBeVisible();
  await expect(bolsa(page).locator('[data-linea]')).toHaveCount(1);
  await expect(bolsa(page).locator('[data-subtotal]')).toHaveText(precio(uno));
  await expect(botonBolsa(page)).toHaveAccessibleName('Bolsa, 1 producto');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('re:bolsa')!))).toEqual({
    [sku(uno)]: 1,
  });
});

test('si el catálogo falla, se puede reintentar', async ({ page }) => {
  let falla = true;
  await page.route('**/datos/catalogo.json', (ruta) =>
    falla ? ruta.fulfill({ status: 500, body: 'error' }) : ruta.fallback(),
  );
  await page.goto('/perfumes/');
  await agregar(page, uno).click();
  await expect(bolsa(page).getByText('No pudimos cargar tu bolsa')).toBeVisible();
  falla = false;
  await bolsa(page).getByRole('button', { name: 'Reintentar' }).click();
  await expect(lineaDe(page, uno)).toBeVisible();
});

test('la bolsa funciona con el teclado', async ({ page }) => {
  await page.goto('/perfumes/');
  await guardar(page, { 're:bolsa': { [sku(uno)]: 1 } });
  await botonBolsa(page).focus();
  await page.keyboard.press('Enter');
  await expect(lineaDe(page, uno)).toBeVisible();
  const dentro = () => page.evaluate(() => !!document.activeElement?.closest('dialog[open]'));
  for (const tecla of ['Tab', 'Shift+Tab']) {
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press(tecla);
      expect(await dentro(), `${tecla} ${i}`).toBe(true);
    }
  }
  await page.keyboard.press('Escape');
  await expect(bolsa(page)).toBeHidden();
  await expect(botonBolsa(page)).toBeFocused();
});

test('en la ficha, el botón de agregar no tapa nada', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/perfumes/${uno.slug}/`);
  const boton = page.getByRole('button', { name: /^Agregar a la bolsa / });
  await expect(boton).toHaveCount(1);
  await expect(boton).toContainText(`Agregar a la bolsa · ${precio(uno)}`);
  await expect(boton).toBeInViewport({ ratio: 1 });

  const barra = page.locator('.barra-compra');
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(boton).toBeInViewport({ ratio: 1 });
  const fin = await page.locator('footer .cierre').boundingBox();
  expect(fin!.y + fin!.height).toBeLessThanOrEqual((await barra.boundingBox())!.y);

  await page.evaluate(() => scrollTo(0, 0));
  const arriba = (await barra.boundingBox())!.y;
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const tapado = await page.evaluate((limite) => {
      const el = document.activeElement as HTMLElement;
      if (el === document.body || el.closest('.barra-compra')) return null;
      return el.getBoundingClientRect().bottom > limite + 1 ? el.outerHTML.slice(0, 120) : null;
    }, arriba);
    expect(tapado).toBeNull();
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(barra).toHaveCSS('position', 'static');
  const columna = await page.locator('.columnas > div').nth(1).boundingBox();
  const caja = await boton.boundingBox();
  expect(caja!.x).toBeGreaterThanOrEqual(columna!.x);
  expect(caja!.x + caja!.width).toBeLessThanOrEqual(columna!.x + columna!.width + 1);
});

test('elegir el tamaño cambia el precio y lo que se agrega', async ({ page }) => {
  test.skip(!doble, 'No product has two sizes to buy');
  const [primera, segunda] = doble!.variantes.filter(comprable);
  await page.goto('/perfumes/');
  await expect(tarjeta(page, doble!).locator('[data-agregar]')).toHaveCount(0);
  await expect(tarjeta(page, doble!)).toContainText('Elegir tamaño');

  await page.goto(`/perfumes/${doble!.slug}/`);
  const boton = page.getByRole('button', { name: /^Agregar a la bolsa / });
  await expect(page.getByRole('radio', { name: new RegExp(`^${primera!.ml} ml`) })).toBeChecked();
  await expect(boton).toContainText(formatearPrecio(primera!.precio));
  await page.getByRole('radio', { name: new RegExp(`^${segunda!.ml} ml`) }).check();
  await expect(boton).toContainText(formatearPrecio(segunda!.precio));
  await boton.click();
  await expect(bolsa(page).locator(`[data-linea="${segunda!.sku}"]`)).toBeVisible();
  await expect(bolsa(page).locator('[data-linea]')).toHaveCount(1);
});

test('lo que no tiene precio o está agotado no se puede agregar', async ({ page }) => {
  for (const p of [sinPrecio, agotado]) {
    if (!p) continue;
    await page.goto('/perfumes/');
    await expect(tarjeta(page, p).locator('[data-agregar]')).toHaveCount(0);
    await page.goto(`/perfumes/${p.slug}/`);
    await expect(page.locator('[data-agregar]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Preguntar por WhatsApp' })).toBeVisible();
  }
});

test('un favorito se guarda y filtra el catálogo', async ({ page }) => {
  const vacio = page.getByText('Aún no tienes favoritos');
  await page.goto('/perfumes/?favoritos=1');
  await expect(vacio).toBeVisible();
  await expect(page.locator('[data-producto]:visible')).toHaveCount(0);

  await page.goto('/perfumes/');
  const corazon = tarjeta(page, dos).getByRole('button', { name: `Favorito: ${dos.nombre}` });
  await expect(corazon).toHaveAttribute('aria-pressed', 'false');
  await corazon.click();
  await expect(corazon).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL('/perfumes/');
  await page.reload();
  await expect(corazon).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('link', { name: 'Favoritos' }).click();
  await expect(page).toHaveURL('/perfumes/?favoritos=1');
  await expect(page.locator('[data-producto]:visible')).toHaveCount(1);
  await expect(tarjeta(page, dos)).toBeVisible();
  await expect(vacio).toHaveCount(0);

  await corazon.click();
  await expect(vacio).toBeVisible();
  await expect(page.locator('#catalogo-total')).toBeFocused();
});

test('las promociones sin aprobar no aparecen en ninguna parte', async ({ page }) => {
  const ocultas = promociones.filter((p) => !p.aprobada);
  const activas = vigentes(promociones, hoy);
  const refs = new Set(promociones.flatMap((p) => p.referencias.map((r) => r.ref)));
  const citados = ordenados.filter((p) => p.variantes.some((v) => refs.has(v.ref)));
  const enBolsa = citados.flatMap((p) =>
    p.variantes.filter((v) => refs.has(v.ref) && comprable(v)).map((v) => [p, v] as const),
  );
  const lineas = enBolsa.map(([p, v]) => ({
    ...linea(p),
    sku: v.sku,
    ref: v.ref,
    ml: v.ml,
    precio: v.precio!,
  }));
  const sinRastro = async (conDescuento = false) => {
    const texto = (await page.locator('body').innerText()).toLowerCase();
    for (const p of ocultas) expect(texto).not.toContain(p.titulo.toLowerCase());
    // The word may only show up where an approved promotion is running.
    if (!conDescuento) expect(texto).not.toContain('descuento');
  };
  const citado = citados[0];
  for (const ruta of ['/', '/perfumes/', ...(citado ? [`/perfumes/${citado.slug}/`] : [])]) {
    await page.goto(ruta);
    await sinRastro(ruta === '/' && activas.length > 0);
  }

  await guardar(page, {
    're:bolsa': Object.fromEntries(lineas.map((l) => [l.sku, 1])),
    're:ciudad': tienda.direccion.ciudad,
  });
  await abrirBolsa(page);
  await expect(bolsa(page).locator('[data-linea]')).toHaveCount(lineas.length);
  const conDescuento = descuentoDe(lineas) !== null;
  await sinRastro(conDescuento || activas.length > 0);
  expect((await mensaje(finalizar(page)))!.toLowerCase().includes('descuento')).toBe(conDescuento);
});

test('la bolsa abierta es accesible y no se desborda', async ({ page }) => {
  await page.goto('/perfumes/');
  await guardar(page, { 're:bolsa': { [sku(uno)]: 2, [sku(dos)]: 1 } });
  for (const ancho of [320, page.viewportSize()!.width]) {
    await page.setViewportSize({ width: ancho, height: 700 });
    await sinDesborde(page);
    await abrirBolsa(page);
    await expect(lineaDe(page, uno)).toBeVisible();
    await sinDesborde(page);
    await accesible(page);
    for (const control of await bolsa(page).locator('button, a, label:has(input)').all()) {
      const caja = await control.boundingBox();
      expect(Math.min(caja!.width, caja!.height)).toBeGreaterThanOrEqual(44);
    }
    await cerrar(page).click();
  }
  await page.goto(`/perfumes/${uno.slug}/`);
  await page.setViewportSize({ width: 320, height: 700 });
  await sinDesborde(page);
  await accesible(page);
});

test('dos pestañas se mantienen sincronizadas', async ({ page, context }) => {
  await page.goto('/perfumes/');
  const otra = await context.newPage();
  await otra.goto('/perfumes/');
  await agregar(page, uno).click();
  await tarjeta(page, dos)
    .getByRole('button', { name: `Favorito: ${dos.nombre}` })
    .waitFor({
      state: 'attached',
    });
  await expect(botonBolsa(otra)).toHaveAccessibleName('Bolsa, 1 producto');
  await tarjeta(otra, dos)
    .getByRole('button', { name: `Favorito: ${dos.nombre}` })
    .click();
  await cerrar(page).click();
  await expect(
    tarjeta(page, dos).getByRole('button', { name: `Favorito: ${dos.nombre}` }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('el menú abre, navega y se cierra', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menú' });
  const enlaces = page.getByRole('navigation', { name: 'Principal' });
  await expect(enlaces.getByRole('link', { name: 'Catálogo' })).toBeHidden();
  await menu.click();
  await enlaces.getByRole('link', { name: 'Visítanos' }).click();
  await expect(enlaces.getByRole('link', { name: 'Visítanos' })).toBeHidden();
  await menu.click();
  await enlaces.getByRole('link', { name: 'Catálogo' }).click();
  await expect(page).toHaveURL('/perfumes/');

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(menu).toBeHidden();
  await expect(enlaces.getByRole('link', { name: 'Catálogo' })).toBeVisible();
});
