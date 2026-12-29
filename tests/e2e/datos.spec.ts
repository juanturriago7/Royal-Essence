import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { CatalogoCliente } from '../../src/lib/catalogoCliente';
import type { Promocion } from '../../src/lib/esquemas';
import { productos } from './catalogo';

const promociones = JSON.parse(readFileSync('src/content/promociones.json', 'utf8')) as Promocion[];

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'escritorio', 'The file is the same at every width');
});

test('el catálogo del navegador trae todo lo necesario y nada sin aprobar', async ({ request }) => {
  const respuesta = await request.get('/datos/catalogo.json');
  expect(respuesta.status()).toBe(200);
  const texto = await respuesta.text();
  const datos = JSON.parse(texto) as CatalogoCliente;

  expect(datos.productos.map((p) => p.slug).sort()).toEqual(productos.map((p) => p.slug).sort());
  for (const p of productos) {
    const publicado = datos.productos.find((d) => d.slug === p.slug)!;
    expect(publicado.variantes).toEqual(p.variantes);
  }

  expect(datos.promociones.map((p) => p.id).sort()).toEqual(
    promociones
      .filter((p) => p.aprobada)
      .map((p) => p.id)
      .sort(),
  );
  for (const p of promociones.filter((p) => !p.aprobada)) expect(texto).not.toContain(p.titulo);

  const { imagen } = datos.productos[0]!;
  expect(imagen.ancho).toBe(400);
  expect(imagen.alto).toBeGreaterThan(0);
  expect((await request.get(imagen.src)).headers()['content-type']).toBe('image/webp');
});
