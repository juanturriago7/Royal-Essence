# Fase 1: Base y SEO. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A static Astro site for Royal Essence with the full catalog imported, one real HTML page per product and per brand, and complete per-page SEO, all readable without JavaScript.

**Architecture:** A one-time Node script imports the demo's data and photos into the repo. Zod schemas validate that data at build time (Astro content collections plus typed config). Pure functions in `src/lib/` feed `.astro` components and static routes. No client-side JavaScript is shipped in this phase.

**Tech Stack:** Astro 7.5.3, TypeScript 6.0.3, Preact 11.3.0 (configured, no islands yet), Zod via `astro/zod`, Vitest 5.1.2, Playwright 1.66.1, ESLint 10, Prettier 3, pnpm 11.21.0, Node 24.18.0.

Sources: `docs/SPEC.md` (sections 2 to 6, Fase 1) and `docs/PENDIENTES.md`.

## Global Constraints

- **Node/pnpm:** the global Node (22.23.2) is too old. Start every Git Bash command block with `export PATH="/c/Users/Invitado/AppData/Local/nvm/v24.18.0:$PATH"`. Verified: with that prefix, `pnpm` (`/c/nvm4w/nodejs/pnpm`, 11.21.0), `pnpm run` and `pnpm exec` all run under Node v24.18.0; corepack is not needed. Never run `nvm use`, `corepack use`, `corepack enable` or change global config. Ignore pnpm's "Update available" notice.
- **Versions:** install the exact versions listed in Task 1. TypeScript stays on 6.x. Import Zod only from `astro/zod`; do not install `zod`.
- **Language:** all UI text in Spanish (es-CO), `<html lang="es-CO">`. Prices in COP, shown as `$170.000`.
- **Never invent data:** no made-up products, notes, families, prices, policies, hours, reviews or stock. Missing data is hidden or labelled "por confirmar". Do not render promotions (all have `aprobada: false`).
- **Reference site** (https://royal-essence-demo.pages.dev/): its catalog, photos, logo and texts may be used. Do not download, read or copy its JS/CSS bundles (`/assets/*`). Never submit its forms or send WhatsApp messages.
- **No JS needed:** everything in this phase works with JavaScript disabled. No `client:*` directives and no `<script>` except JSON-LD.
- **URLs:** `trailingSlash: 'always'`; internal links end in `/`. Never use `#/` routes.
- **Design tokens:** fondo `#080808`, profundo `#151310`, superficie `#1B1916`, elevado `#27231E`, texto `#F6F1E8`, secundario `#C1B8AA`, acento `#DFB771`, ambar `#BA7937`, marfil `#F5E8D0`, borde `#433B30`. Fonts: Cormorant Garamond (titles), Inter Tight (text), IBM Plex Mono (labels).
- **Quality:** product images carry `alt` "Marca Nombre, ml", `width` and `height`; touch targets at least 44 px; visible keyboard focus; `prefers-reduced-motion` respected in any transition.
- **Out of scope (later phases):** search, filters, sorting, bag, favorites, recommender, carousel, animation, legal pages, analytics. Do not add dead buttons or links for them. Do not install Nano Stores.
- **Git:** work on `fase-1-base-seo`. Do not push. Every commit message ends with `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`.
- **Before each commit** (except the docs-only commit in Task 1, Step 1) run `pnpm lint && pnpm check && pnpm test`; all must pass.

## File Map

```
astro.config.ts, tsconfig.json, eslint.config.js, .prettierrc.json, .prettierignore,
vitest.config.ts, playwright.config.ts, .nvmrc, .gitignore, .github/workflows/ci.yml   (T1)
scripts/importar-catalogo.ts        download and write files                           (T2)
scripts/lib/normalizar.ts           pure raw -> clean mapping and report               (T2)
src/content.config.ts               collections productos, promociones                 (T2)
src/content/{productos,promociones}.json                                               (T2)
src/config/{marca,tienda,contenido,carrusel}.json                                      (T2)
src/assets/{productos,recortes,marca}/                                                 (T2)
src/lib/entorno.ts                  SITE_URL / indexing rules                          (T1)
src/lib/esquemas.ts, config.ts      Zod schemas; validated config                      (T2)
src/lib/{productos,precios,whatsapp,textos}.ts   pure display helpers                  (T3)
src/lib/catalogo.ts                 only file calling getCollection for products       (T3)
src/lib/seo.ts                      titles, descriptions, JSON-LD                      (T4)
src/layouts/Base.astro                                                                 (T1 minimal, T3, T4)
src/components/*.astro, src/styles/{tokens,global}.css                                 (T3)
src/pages/...                                                                          (T1 minimal home, T3, T4)
tests/unit/*.test.ts, tests/e2e/*.spec.ts
```

---

## Task 1: Proyecto, herramientas y CI

**Files:**
- Create: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` (pnpm writes these two), `astro.config.ts`, `tsconfig.json`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `.gitignore`, `.nvmrc`, `vitest.config.ts`, `playwright.config.ts`, `.github/workflows/ci.yml`
- Create: `src/env.d.ts`, `src/lib/entorno.ts`, `src/layouts/Base.astro`, `src/pages/index.astro`
- Modify: `README.md`
- Test: `tests/unit/entorno.test.ts`, `tests/e2e/base.spec.ts`

**Interfaces:**
- Produces: `resolverEntorno(env: Record<string, string | undefined>): { sitio: string; indexable: boolean }`; global constant `__INDEXABLE__: boolean`; `Base.astro` with props `{ titulo: string; descripcion: string; noindex?: boolean }`, a default slot and a named slot `head`; Playwright projects `movil` (390 px), `escritorio` (1440 px), `sin-js`.

- [ ] **Step 1: Commit the existing docs**

```bash
git add docs/ && git commit -m "docs: add spec, pending data and phase 1 plan

Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>"
```

- [ ] **Step 2: Create `package.json` and install**

```json
{
  "name": "royal-essence",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@11.21.0",
  "engines": { "node": ">=24.18.0" },
  "scripts": {
    "dev": "astro dev",
    "build": "astro build",
    "preview": "astro preview",
    "check": "astro check",
    "lint": "eslint . && prettier --check .",
    "format": "prettier --write .",
    "test": "vitest run",
    "test:e2e": "playwright test",
    "importar": "node scripts/importar-catalogo.ts"
  }
}
```

```bash
export PATH="/c/Users/Invitado/AppData/Local/nvm/v24.18.0:$PATH"
pnpm add astro@7.5.3 @astrojs/preact@6.1.7 @astrojs/sitemap@3.7.8 preact@11.3.0 sharp@0.35.6
pnpm add -D typescript@6.0.3 @astrojs/check@0.9.12 @types/node@24 vitest@5.1.2 @playwright/test@1.66.1 @axe-core/playwright@4.14.1 eslint@10.17.0 eslint-plugin-astro@3.2.3 typescript-eslint@8.77.0 prettier@3.10.3 prettier-plugin-astro@1.1.2
pnpm exec playwright install chromium
```

pnpm adds `minimumReleaseAgeExclude` entries to `pnpm-workspace.yaml` because these versions are recent. That is expected: commit the file.

- [ ] **Step 3: Write the config files**

`.nvmrc`: `24.18.0`. `.gitignore`: `node_modules/`, `dist/`, `dist-prod/`, `.astro/`, `.env*`, `test-results/`, `playwright-report/`, `.superpowers/`. `.prettierignore`: `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `dist`, `dist-prod`, `.astro`, `docs`, `src/content/*.json`, `src/config/*.json`.

`tsconfig.json`:
```json
{
  "extends": "astro/tsconfigs/strictest",
  "include": [".astro/types.d.ts", "**/*"],
  "exclude": ["dist", "dist-prod"],
  "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "preact" }
}
```

`.prettierrc.json`:
```json
{
  "singleQuote": true,
  "printWidth": 100,
  "endOfLine": "auto",
  "plugins": ["prettier-plugin-astro"],
  "overrides": [{ "files": "*.astro", "options": { "parser": "astro" } }]
}
```

`eslint.config.js`:
```js
import astro from 'eslint-plugin-astro';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist', 'dist-prod', '.astro', 'test-results', 'playwright-report'] },
  tseslint.configs.recommended,
  astro.configs.recommended,
);
```

`vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['tests/unit/**/*.test.ts'] } });
```

`playwright.config.ts`:
```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env['CI'],
  use: { baseURL: 'http://localhost:4321', browserName: 'chromium' },
  webServer: {
    command: 'pnpm preview',
    url: 'http://localhost:4321/',
    reuseExistingServer: false,
  },
  projects: [
    { name: 'movil', testIgnore: /sin-js/, use: { viewport: { width: 390, height: 844 } } },
    { name: 'escritorio', testIgnore: /sin-js/, use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'sin-js',
      testMatch: /sin-js/,
      use: { javaScriptEnabled: false, viewport: { width: 390, height: 844 } },
    },
  ],
});
```

- [ ] **Step 4: Write the failing test for the environment rules**

`tests/unit/entorno.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { resolverEntorno } from '../../src/lib/entorno';

describe('resolverEntorno', () => {
  it('uses localhost and noindex by default', () => {
    expect(resolverEntorno({})).toEqual({ sitio: 'http://localhost:4321', indexable: false });
  });
  it('uses the Cloudflare preview URL without indexing it', () => {
    expect(resolverEntorno({ CF_PAGES_URL: 'https://abc.pages.dev' })).toEqual({
      sitio: 'https://abc.pages.dev',
      indexable: false,
    });
  });
  it('prefers SITE_URL and indexes only when told to', () => {
    const env = { SITE_URL: 'https://ejemplo.test', CF_PAGES_URL: 'https://abc.pages.dev' };
    expect(resolverEntorno(env)).toEqual({ sitio: 'https://ejemplo.test', indexable: false });
    expect(resolverEntorno({ ...env, PERMITIR_INDEXACION: 'true' }).indexable).toBe(true);
  });
  it('rejects indexing without an https SITE_URL', () => {
    expect(() => resolverEntorno({ PERMITIR_INDEXACION: 'true' })).toThrow(/SITE_URL/);
    expect(() =>
      resolverEntorno({ PERMITIR_INDEXACION: 'true', SITE_URL: 'http://ejemplo.test' }),
    ).toThrow(/SITE_URL/);
  });
});
```

Run `pnpm test`. Expected: FAIL, module `entorno` not found.

- [ ] **Step 5: Implement `src/lib/entorno.ts` and the Astro config**

```ts
export interface Entorno {
  sitio: string;
  indexable: boolean;
}

export function resolverEntorno(env: Record<string, string | undefined>): Entorno {
  const indexable = env['PERMITIR_INDEXACION'] === 'true';
  if (indexable && !env['SITE_URL']?.startsWith('https://')) {
    throw new Error('PERMITIR_INDEXACION=true necesita SITE_URL con el dominio https definitivo');
  }
  return {
    sitio: env['SITE_URL'] ?? env['CF_PAGES_URL'] ?? 'http://localhost:4321',
    indexable,
  };
}
```

`src/env.d.ts`: `declare const __INDEXABLE__: boolean;`

`astro.config.ts` (the pattern below was verified on 7.5.3):
```ts
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';
import { resolverEntorno } from './src/lib/entorno';

const entorno = resolverEntorno(process.env);

export default defineConfig({
  site: entorno.sitio,
  output: 'static',
  trailingSlash: 'always',
  integrations: [preact(), sitemap()],
  vite: { define: { __INDEXABLE__: JSON.stringify(entorno.indexable) } },
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: 'Cormorant Garamond',
      cssVariable: '--fuente-titulo',
      weights: [500, 600],
      styles: ['normal', 'italic'],
      subsets: ['latin'],
      fallbacks: ['serif'],
    },
    {
      provider: fontProviders.fontsource(),
      name: 'Inter Tight',
      cssVariable: '--fuente-texto',
      weights: [400, 500, 600],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['sans-serif'],
    },
    {
      provider: fontProviders.fontsource(),
      name: 'IBM Plex Mono',
      cssVariable: '--fuente-mono',
      weights: [400, 500],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['monospace'],
    },
  ],
});
```

- [ ] **Step 6: Minimal layout, page and smoke test**

`Base.astro`: `<html lang="es-CO">`, charset, viewport, `theme-color` `#080808`, `<title>`, `<meta name="description">`, `<Font cssVariable="..." />` (from `astro:assets`) for the three fonts, `<slot name="head" />`, and `<meta name="robots" content="noindex, nofollow">` when `noindex || !__INDEXABLE__`. `index.astro` uses it with an `<h1>Royal Essence</h1>` (replaced in Task 3).

`tests/e2e/base.spec.ts`:
```ts
import { expect, test } from '@playwright/test';

test('la home carga en español y no se indexa fuera de producción', async ({ page }) => {
  const respuesta = await page.goto('/');
  expect(respuesta?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-CO');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});
```

- [ ] **Step 7: CI and README**

`.github/workflows/ci.yml`:
```yaml
name: CI
on:
  push:
    branches: [main, develop]
  pull_request:
permissions:
  contents: read
jobs:
  verificar:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm check
      - run: pnpm test
      - run: pnpm build
      - run: pnpm exec playwright install --with-deps chromium
      - run: pnpm test:e2e
```

README (Spanish, short): requirements (Node 24.18, pnpm 11), the script list, and the two variables. `SITE_URL` is the public domain; `PERMITIR_INDEXACION=true` is set only in Cloudflare's Production environment. Both are read from the process environment, not from `.env`.

- [ ] **Step 8: Verify and commit**

```bash
export PATH="/c/Users/Invitado/AppData/Local/nvm/v24.18.0:$PATH"
pnpm format && pnpm lint && pnpm check && pnpm test && pnpm build && pnpm test:e2e
git add -A && git commit -m "feat: scaffold Astro project with tooling and CI

Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>"
```
Expected: 0 errors from `check`; 4 unit tests and 2 e2e tests pass (the `sin-js` project has no tests yet).

---

## Task 2: Importación y validación del catálogo

**Files:**
- Create: `src/lib/esquemas.ts`, `src/lib/config.ts`, `src/content.config.ts`, `scripts/lib/normalizar.ts`, `scripts/importar-catalogo.ts`
- Generated by the script and committed: `src/content/{productos,promociones}.json`, `src/config/{marca,tienda,contenido,carrusel}.json`, `src/assets/productos/<slug>.webp` (147), `src/assets/recortes/<slug>.webp` (14), `src/assets/marca/{logo.webp,monograma.webp,og.jpg}`, `public/{favicon.svg,apple-touch-icon.png}`, `docs/reporte-catalogo.md`
- Modify: `docs/PENDIENTES.md` (link to the report)
- Test: `tests/unit/normalizar.test.ts`, `tests/unit/datos.test.ts`

**Interfaces:**
- Consumes: the Task 1 project; `pnpm importar`.
- Produces: `esquemaProducto(imagen)`, `esquemaPromocion`, `esquemaMarca`, `esquemaTienda`, `esquemaContenido`, `crearEsquemaCarrusel(slugs)`; types `ProductoFuente`, `Variante`, `Marca`, `Tienda`; collections `productos` and `promociones`; from `config.ts`, the validated constants `marca`, `tienda`, `contenido`, `carrusel`.

- [ ] **Step 1: Write `src/lib/esquemas.ts`**

Use strict objects throughout, so an unknown or misspelled key breaks the build.

```ts
import { z } from 'astro/zod';

const texto = z.string().trim().min(1);
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const fecha = z.iso.date().nullable();

export const esquemaVariante = z.strictObject({
  sku: texto,
  ref: z.string().regex(/^RE-\d{3,}$/),
  ml: z.number().int().positive(),
  precio: z.number().int().positive().nullable(), // null = por confirmar
  disponible: z.boolean().nullable(), // null = por confirmar
});

export const esquemaProducto = <T extends z.ZodType>(imagen: T) =>
  z
    .strictObject({
      id: slug, // required by Astro's file() loader
      slug,
      marca: texto,
      nombre: texto,
      categoria: texto,
      genero: z.enum(['Hombre', 'Mujer', 'Unisex']),
      concentracion: texto,
      familia: texto.nullable(),
      descripcion: texto,
      notasSalida: z.array(texto),
      notasCorazon: z.array(texto),
      notasFondo: z.array(texto),
      ocasiones: z.array(texto),
      alias: z.array(texto),
      busqueda: texto.nullable(),
      imagenes: z.array(imagen).min(1),
      variantes: z.array(esquemaVariante).min(1),
      destacado: z.boolean(),
      ordenEditorial: z.number().int(),
      fotoPendiente: z.boolean(),
    })
    .refine((p) => p.id === p.slug, 'id y slug deben coincidir');

const basePromocion = {
  id: slug,
  muestra: z.boolean(),
  aprobada: z.boolean(),
  titulo: texto,
  texto,
  accion: texto,
  referencias: z.array(z.strictObject({ ref: texto, perfume: texto })).min(1),
  desde: fecha,
  hasta: fecha,
  cupos: z.number().int().positive().nullable(),
  limitePorBolsa: z.number().int().positive(),
  condiciones: texto.nullable(),
};
const porcentaje = z.number().positive().max(100);

export const esquemaPromocion = z.discriminatedUnion('tipo', [
  z.strictObject({ ...basePromocion, tipo: z.literal('comboFijo'), total: z.number().int().positive() }),
  z.strictObject({
    ...basePromocion,
    tipo: z.literal('porcentajeMenor'),
    cantidad: z.number().int().min(2),
    distintas: z.boolean(),
    porcentaje,
  }),
  z.strictObject({ ...basePromocion, tipo: z.literal('porcentajeUnidad'), porcentaje }),
]);

export const esquemaMarca = z.strictObject({
  nombre: texto,
  descriptor: texto,
  pais: texto,
  idioma: z.literal('es-CO'),
  tituloPagina: texto,
  descripcion: texto,
});

export const esquemaTienda = z.strictObject({
  moneda: z.literal('COP'),
  protagonista: slug,
  anatomia: slug,
  whatsapp: z.strictObject({
    numero: z.string().regex(/^57\d{10}$/),
    saludo: texto,
    saludoConsulta: texto,
    saludoAgotado: texto,
    saludoAsesoria: texto,
    saludoBusqueda: texto,
    cierre: texto,
  }),
  contacto: z.strictObject({
    correo: z.email(),
    instagram: texto,
    tiktok: texto,
    atencion: texto,
    horario: texto.nullable(),
  }),
  direccion: z.strictObject({ calle: texto, ciudad: texto, pais: texto }),
  envios: z.strictObject({
    tarifas: z.array(z.strictObject({ ciudad: texto, costo: z.number().int().nonnegative() })),
  }),
  condiciones: z.strictObject({
    pagos: texto.nullable(),
    envios: texto.nullable(),
    cambios: texto.nullable(),
    garantia: texto.nullable(),
  }),
});

// Values may contain "\n" (line break) and *emphasis*.
export const esquemaContenido = z.record(z.string(), texto);

const recorte = z.strictObject({
  tono: z.string().regex(/^#[0-9A-F]{6}$/i),
  recorte: texto, // file name inside src/assets/recortes/
  ancho: z.number().int().positive(),
  alto: z.number().int().positive(),
});

export const crearEsquemaCarrusel = (slugs: ReadonlySet<string>) => {
  const enCatalogo = slug.refine((s) => slugs.has(s), 'El carrusel cita un producto inexistente');
  return z.strictObject({
    portada: enCatalogo,
    productos: z.record(enCatalogo, recorte),
    ofertas: z.record(enCatalogo, recorte),
  });
};

export type Variante = z.infer<typeof esquemaVariante>;
export type ProductoFuente = z.infer<ReturnType<typeof esquemaProducto<z.ZodString>>>;
export type Marca = z.infer<typeof esquemaMarca>;
export type Tienda = z.infer<typeof esquemaTienda>;
```

- [ ] **Step 2: Write the failing normalization test**

`tests/unit/normalizar.test.ts` (inputs are test fixtures, not catalog data):
```ts
import { describe, expect, it } from 'vitest';
import { crearReporte, normalizarCarrusel, normalizarProducto } from '../../scripts/lib/normalizar';

const crudo = {
  id: 'casa-prueba', slug: 'casa-prueba', marca: 'Casa', nombre: 'Prueba', categoria: 'Árabes',
  genero: 'Unisex', concentracion: 'Eau de Parfum', familia: '', descripcion: 'Texto de prueba.',
  notasSalida: [], notasCorazon: [], notasFondo: [], ocasiones: [], alias: [], busqueda: '',
  imagenes: ['img/products/casa-prueba.webp'], miniatura: 'img/products/m/casa-prueba.webp',
  variantes: [{ sku: 'CASA-PRUEBA-100', ref: 'RE-900', ml: 100, precio: null, stock: null, disponible: false }],
  destacado: false, ordenEditorial: 1,
};

describe('normalizarProducto', () => {
  it('turns empty text into null and drops derived fields', () => {
    const p = normalizarProducto(crudo);
    expect(p.familia).toBeNull();
    expect(p.busqueda).toBeNull();
    expect(p.fotoPendiente).toBe(false);
    expect(p.imagenes).toEqual(['../assets/productos/casa-prueba.webp']);
    expect(p).not.toHaveProperty('miniatura');
    expect(p.variantes[0]).toEqual({
      sku: 'CASA-PRUEBA-100', ref: 'RE-900', ml: 100, precio: null, disponible: false,
    });
  });
  it('rejects unusable data instead of guessing', () => {
    expect(() => normalizarProducto({ ...crudo, nombre: '' })).toThrow();
    expect(() => normalizarProducto({ ...crudo, genero: 'Otro' })).toThrow();
  });
});

describe('normalizarCarrusel', () => {
  it('leaves out the editorial pieces', () => {
    const pieza = { tono: '#8A6A3C', recorte: 'img/products/recortes/casa-prueba.webp', ancho: 1, alto: 2 };
    const c = normalizarCarrusel(
      { portada: 'casa-prueba', vinculos: {}, productos: { 'casa-prueba': pieza }, ofertas: {}, editorial: { ajeno: pieza } },
      new Set(['casa-prueba']),
    );
    expect(c.productos['casa-prueba']?.recorte).toBe('casa-prueba.webp');
    expect(JSON.stringify(c)).not.toContain('ajeno');
  });
});

describe('crearReporte', () => {
  it('lists every kind of missing data', () => {
    const r = crearReporte([normalizarProducto({ ...crudo, fotoPendiente: true })]);
    expect(r).toContain('## Sin familia olfativa ni ocasión (1)');
    expect(r).toContain('## Sin notas olfativas (1)');
    expect(r).toContain('## Variantes sin precio (1)');
    expect(r).toContain('## Variantes no disponibles (1)');
    expect(r).toContain('## Foto pendiente (1)');
    expect(r).toContain('RE-900');
  });
});
```
Run `pnpm test`. Expected: FAIL, module `normalizar` not found.

- [ ] **Step 3: Implement `scripts/lib/normalizar.ts`**

Pure functions that take `unknown`-like JSON and return schema-parsed data (Node 24 runs `.ts` directly, so use only erasable TypeScript, and import with the extension: `../../src/lib/esquemas.ts`):

- `normalizarProducto(crudo): ProductoFuente`, parsed with `esquemaProducto(z.string())`.
- `normalizarPromocion(cruda)`: `''` becomes `null` in `desde`, `hasta` and `condiciones`; keep `muestra` and `aprobada` unchanged.
- `normalizarMarca(brand)`: drops `anio`.
- `normalizarTienda(store, cliente)`: field mapping `contacto.*` and `whatsapp.*` from `store`; `direccion` from `cliente.tienda` (`direccion` becomes `calle`); `condiciones` from `store.condiciones`, and `garantia` from `cliente.politicas.garantia`; `''` becomes `null`; `envios.tarifas` is `[]`. Do not import `demo`, `mayorista`, `preciosEspeciales`, `servicios` or `medicion`.
- `normalizarCarrusel(carrusel, slugs)`: keeps `portada`, `productos` and `ofertas`; reduces `recorte` to its file name; drops `editorial`, `vinculos` and `_nota`.
- `crearReporte(productos): string`: Markdown in Spanish with the five headings the test expects, one list item per product or variant (`Marca Nombre`, plus `ref` for variants). Products missing only family or only occasions also belong in the first section.

Run `pnpm test`. Expected: PASS.

- [ ] **Step 4: Implement `scripts/importar-catalogo.ts`**

1. Stop with a clear message if `src/content/productos.json` exists and `--forzar` was not passed. After this import the repo's JSON is the source of truth and the client will edit it.
2. Fetch from `https://royal-essence-demo.pages.dev/`: `data/products.json`, `config/{brand,cliente,store,content,carrusel}.json`.
3. Normalize and validate everything in memory before writing any file.
4. Download images, at most 8 at a time: `img/products/<slug>.webp`, the recortes, `img/marca/logo.webp`, `img/marca/monograma-s.webp` (saved as `monograma.webp`), `og.jpg`, `favicon.svg`, `apple-touch-icon.png`.
5. **Trap:** this host answers missing files with status 200 and the home page's HTML. Require `response.ok` and a `content-type` that starts with `image/`; otherwise throw naming the URL. For JSON, let `JSON.parse` fail loudly.
6. Write JSON with two-space indentation and a final newline, write `docs/reporte-catalogo.md`, and print the totals: `productos, variantes, marcas, sin familia, sin notas, sin precio, foto pendiente, destacados`.

- [ ] **Step 5: Run the import once and check the totals**

```bash
export PATH="/c/Users/Invitado/AppData/Local/nvm/v24.18.0:$PATH"
pnpm importar
ls src/assets/productos | wc -l   # 147
ls src/assets/recortes | wc -l    # 14
```
Expected totals: 147 productos, 148 variantes, 19 marcas, 86 sin familia, 115 sin notas, 2 sin precio, 4 con foto pendiente, 11 destacados. If any differ, stop and report it: the demo changed. Do not adjust data by hand.

- [ ] **Step 6: Define the collections and the config**

`src/content.config.ts`:
```ts
import { file } from 'astro/loaders';
import { defineCollection } from 'astro:content';
import { esquemaProducto, esquemaPromocion } from './lib/esquemas';

export const collections = {
  productos: defineCollection({
    loader: file('src/content/productos.json'),
    schema: ({ image }) => esquemaProducto(image()), // paths are relative to the JSON file
  }),
  promociones: defineCollection({
    loader: file('src/content/promociones.json'),
    schema: esquemaPromocion,
  }),
};
```

`src/lib/config.ts` imports the four config JSON files and `productos.json`, and exports `marca`, `tienda`, `contenido` and `carrusel`, each the result of `.parse()`. It throws if `tienda.protagonista` or `tienda.anatomia` is not a catalog slug. Import `marca` in `Base.astro` (for example `og:site_name`), so the build always runs this validation.

- [ ] **Step 7: Write the data integrity test**

`file()` only warns about duplicate ids, so uniqueness is tested here. Check invariants, not totals, because the client will edit the catalog.

`tests/unit/datos.test.ts`:
```ts
import { existsSync } from 'node:fs';
import { z } from 'astro/zod';
import { describe, expect, it } from 'vitest';
import productosJson from '../../src/content/productos.json';
import promocionesJson from '../../src/content/promociones.json';
import { carrusel, tienda } from '../../src/lib/config';
import { crearEsquemaCarrusel, esquemaProducto, esquemaPromocion } from '../../src/lib/esquemas';

const productos = z.array(esquemaProducto(z.string())).parse(productosJson);
const variantes = productos.flatMap((p) => p.variantes);
const repetidos = (v: string[]) => v.filter((x, i) => v.indexOf(x) !== i);

describe('catálogo', () => {
  it('has unique slugs, SKUs and references', () => {
    expect(repetidos(productos.map((p) => p.slug))).toEqual([]);
    expect(repetidos(variantes.map((v) => v.sku))).toEqual([]);
    expect(repetidos(variantes.map((v) => v.ref))).toEqual([]);
  });
  it('has every photo on disk', () => {
    const rutas = productos.flatMap((p) => p.imagenes).map((r) => r.replace('../', 'src/'));
    expect(rutas.filter((r) => !existsSync(r))).toEqual([]);
  });
});

describe('configuración', () => {
  it('has valid promotions that cite existing references', () => {
    const refs = new Set(variantes.map((v) => v.ref));
    const promos = z.array(esquemaPromocion).parse(promocionesJson);
    expect(promos.flatMap((p) => p.referencias).filter((r) => !refs.has(r.ref))).toEqual([]);
  });
  it('has every carousel cut-out on disk', () => {
    const piezas = [...Object.values(carrusel.productos), ...Object.values(carrusel.ofertas)];
    expect(piezas.filter((p) => !existsSync(`src/assets/recortes/${p.recorte}`))).toEqual([]);
  });
  it('rejects a carousel slug that is not in the catalog', () => {
    expect(crearEsquemaCarrusel(new Set(['otro'])).safeParse(carrusel).success).toBe(false);
  });
  it('keeps unknown policies empty', () => {
    expect(tienda.whatsapp.numero).toMatch(/^57/);
    expect(Object.values(tienda.condiciones)).not.toContain('');
  });
});
```

- [ ] **Step 8: Prove that bad data breaks the build**

Temporarily change one `genero` in `productos.json` to `"Otro"`; `pnpm build` must fail naming the product. Restore it. Then change one key under `carrusel.json` `productos` to `valentino-inexistente`; the build must fail again. Restore it, and confirm that `pnpm build` passes.

- [ ] **Step 9: Link the report and commit**

In `docs/PENDIENTES.md`, replace "(la importación genera la lista)" with "(lista en `docs/reporte-catalogo.md`)".

```bash
export PATH="/c/Users/Invitado/AppData/Local/nvm/v24.18.0:$PATH"
pnpm format && pnpm lint && pnpm check && pnpm test && pnpm build
git add -A && git commit -m "feat: import and validate product catalog

Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>"
```

---

## Task 3: Diseño, componentes y páginas

**Files:**
- Create: `src/styles/tokens.css`, `src/styles/global.css`
- Create: `src/lib/productos.ts`, `src/lib/precios.ts`, `src/lib/whatsapp.ts`, `src/lib/textos.ts`, `src/lib/catalogo.ts`
- Create: `src/components/{Header,Footer,TarjetaProducto,RejillaProductos,Migas,TextoConfig}.astro`
- Create: `src/pages/perfumes/index.astro`, `src/pages/perfumes/[slug].astro`, `src/pages/marcas/[marca].astro`, `src/pages/404.astro`
- Modify: `src/layouts/Base.astro`, `src/pages/index.astro`
- Test: `tests/unit/presentacion.test.ts`, `tests/e2e/sin-js.spec.ts`, `tests/e2e/paginas.spec.ts`

**Interfaces:**
- Consumes: `Base.astro` props `{ titulo, descripcion, noindex? }` and slot `head`; types `ProductoFuente`, `Variante` from `src/lib/esquemas`; `marca`, `tienda`, `contenido` from `src/lib/config`; collection `productos`.
- Produces (used by Task 4 and Phase 2):

```ts
// src/lib/productos.ts (pure, must not import astro:content)
export type DatosProducto = Omit<ProductoFuente, 'imagenes'>;
export type Estado = 'Disponible' | 'Agotado' | 'Disponibilidad por confirmar';
export interface MarcaCatalogo { nombre: string; slug: string; total: number }
export function slugMarca(nombre: string): string;
export function textoTamanos(variantes: Variante[]): string;      // "60 ml y 100 ml"
export function altProducto(p: DatosProducto): string;            // "Lattafa Khamrah, 100 ml"
export function estadoVariante(v: Variante): Estado;
export function ordenar<T extends DatosProducto>(ps: T[]): T[];   // ordenEditorial, then nombre
export function destacados<T extends DatosProducto>(ps: T[], maximo: number): T[];
export function marcasDe(ps: DatosProducto[]): MarcaCatalogo[];   // alphabetical; throws on slug clash
// src/lib/precios.ts
export function formatearPrecio(valor: number): string;           // "$170.000", no space
export function textoPrecio(variantes: Variante[]): string;       // price | "Desde ..." | "Precio por confirmar"
// src/lib/whatsapp.ts
export function mensajeConsulta(saludo: string, p: DatosProducto): string;
export function enlaceWhatsapp(numero: string, mensaje: string): string;
// src/lib/textos.ts
export function segmentar(texto: string): { texto: string; enfasis: boolean }[][]; // lines -> segments
export function textoPlano(texto: string): string;
// src/lib/catalogo.ts
export type Producto = CollectionEntry<'productos'>['data'];
export function obtenerProductos(): Promise<Producto[]>;          // already sorted
// src/components/Migas.astro: props { migas: Miga[] }; Miga is exported from src/lib/productos.ts
export interface Miga { nombre: string; ruta: string }            // ruta like "/perfumes/"
```

- [ ] **Step 1: Write the failing tests for the helpers**

`tests/unit/presentacion.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import type { Variante } from '../../src/lib/esquemas';
import { formatearPrecio, textoPrecio } from '../../src/lib/precios';
import {
  altProducto, destacados, estadoVariante, marcasDe, slugMarca, textoTamanos,
  type DatosProducto,
} from '../../src/lib/productos';
import { segmentar, textoPlano } from '../../src/lib/textos';
import { enlaceWhatsapp, mensajeConsulta } from '../../src/lib/whatsapp';

const v = (cambios: Partial<Variante> = {}): Variante => ({
  sku: 'X-100', ref: 'RE-900', ml: 100, precio: 170000, disponible: true, ...cambios,
});
const p = (cambios: Partial<DatosProducto> = {}): DatosProducto => ({
  id: 'casa-prueba', slug: 'casa-prueba', marca: 'Casa', nombre: 'Prueba', categoria: 'Árabes',
  genero: 'Unisex', concentracion: 'Eau de Parfum', familia: null, descripcion: 'Texto.',
  notasSalida: [], notasCorazon: [], notasFondo: [], ocasiones: [], alias: [], busqueda: null,
  variantes: [v()], destacado: false, ordenEditorial: 1, fotoPendiente: false, ...cambios,
});
const dos = [v({ ml: 60, precio: 195000 }), v({ precio: 254000 })];

describe('precios', () => {
  it('formats COP without spaces or decimals', () => {
    expect(formatearPrecio(170000)).toBe('$170.000');
    expect(formatearPrecio(1250000)).toBe('$1.250.000');
  });
  it('summarizes variant prices', () => {
    expect(textoPrecio([v()])).toBe('$170.000');
    expect(textoPrecio(dos)).toBe('Desde $195.000');
    expect(textoPrecio([v(), v()])).toBe('$170.000');
    expect(textoPrecio([v({ precio: null })])).toBe('Precio por confirmar');
    expect(textoPrecio([v({ precio: null }), v()])).toBe('Desde $170.000');
  });
});

describe('productos', () => {
  it('describes sizes and alt text', () => {
    expect(textoTamanos(dos)).toBe('60 ml y 100 ml');
    expect(altProducto(p())).toBe('Casa Prueba, 100 ml');
  });
  it('maps availability, including unknown', () => {
    expect([true, false, null].map((d) => estadoVariante(v({ disponible: d })))).toEqual([
      'Disponible', 'Agotado', 'Disponibilidad por confirmar',
    ]);
  });
  it('builds brand slugs and counts', () => {
    expect(slugMarca('Maison Alhambra')).toBe('maison-alhambra');
    expect(slugMarca(' Café  Ñandú ')).toBe('cafe-nandu');
    expect(marcasDe([p({ marca: 'Zeta' }), p({ marca: 'Alfa' }), p({ marca: 'Zeta' })])).toEqual([
      { nombre: 'Alfa', slug: 'alfa', total: 1 },
      { nombre: 'Zeta', slug: 'zeta', total: 2 },
    ]);
    expect(() => marcasDe([p({ marca: 'Rave' }), p({ marca: 'RAVE' })])).toThrow(/rave/);
  });
  it('picks featured products in editorial order without mutating the input', () => {
    const lista = [3, 1, 2].map((n) => p({ destacado: n !== 2, ordenEditorial: n }));
    expect(destacados(lista, 8).map((x) => x.ordenEditorial)).toEqual([1, 3]);
    expect(destacados(lista, 1)).toHaveLength(1);
    expect(lista.map((x) => x.ordenEditorial)).toEqual([3, 1, 2]);
  });
});

describe('textos y WhatsApp', () => {
  it('parses line breaks and emphasis', () => {
    expect(segmentar('La *colección*')).toEqual([
      [{ texto: 'La ', enfasis: false }, { texto: 'colección', enfasis: true }],
    ]);
    expect(segmentar('a\nb')).toHaveLength(2);
    expect(textoPlano('Una\nque deje *firma*.')).toBe('Una que deje firma.');
  });
  it('builds an encoded inquiry link', () => {
    const url = new URL(enlaceWhatsapp('573000000000', mensajeConsulta('Hola:', p())));
    expect(url.origin + url.pathname).toBe('https://wa.me/573000000000');
    expect(url.searchParams.get('text')).toBe('Hola:\nCasa Prueba, 100 ml (RE-900)');
  });
});
```
Run `pnpm test`. Expected: FAIL, modules not found.

- [ ] **Step 2: Implement the helpers**

Notes: `Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })` puts a non-breaking space after `$`; strip all whitespace. Use `Intl.ListFormat('es-CO')` for sizes. `slugMarca`: NFD, remove combining marks, lowercase, non-alphanumerics to `-`, trim. For several variants, `mensajeConsulta` lists every ref: `(RE-145, RE-146)`. Run `pnpm test`. Expected: PASS.

- [ ] **Step 3: Write the failing no-JS acceptance test**

This is the phase's acceptance test. `tests/e2e/sin-js.spec.ts`:
```ts
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { ProductoFuente } from '../../src/lib/esquemas';
import { formatearPrecio } from '../../src/lib/precios';
import { altProducto, marcasDe } from '../../src/lib/productos';

const productos = JSON.parse(readFileSync('src/content/productos.json', 'utf8')) as ProductoFuente[];

test('todas las fichas muestran nombre, precio, descripción e imagen', async ({ page, request }) => {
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
      const imagen = ficha.getByRole('img', { name: altProducto(p), exact: true });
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
```
Run `pnpm build && pnpm test:e2e --project=sin-js`. Expected: FAIL (404 on the first product page).

- [ ] **Step 4: Tokens, global styles and layout**

First look at the reference in a real browser at 1440 and 390 px: catalog and `/#/producto/lattafa-khamrah`. Click "Saltar" or wait about 9 seconds for the intro. If it does not open, report it; do not guess.

- `tokens.css`: the ten colors as `--color-*`, spacing, radii (cards 8 px, controls 2 px), `--ancho-maximo: 1330px`, and a fluid type scale with `clamp()`. The font variables already come from the Fonts API.
- `global.css`: small reset, base typography, `:focus-visible` outline in `--color-acento`, `.solo-lectores`, `.boton` (filled gold) and `.boton--borde`, a skip link, and a `prefers-reduced-motion` rule. Component styles stay in each `.astro` file.
- `Base.astro`: imports both CSS files; renders skip link, `Header`, `<main id="contenido">`, `Footer`; links `/favicon.svg` and `/apple-touch-icon.png`; preloads only `--fuente-titulo`.

- [ ] **Step 5: Components**

- `TextoConfig.astro` (`{ texto: string }`): renders `segmentar()` output, `<br />` between lines and `<em>` in gold italic. Never use `set:html`.
- `Header.astro`: sticky, dark, with a thin bottom border. Crown monogram (`monograma.webp`, `alt=""`) plus "Royal Essence" in gold small caps, linking to `/` with an `aria-label`. `<nav aria-label="Principal">`: "Catálogo" (`/perfumes/`) and "Visítanos" (`#visitanos`), with `aria-current="page"`. Two links fit at 390 px, so there is no menu button in this phase.
- `Footer.astro`: `contenido['footer.titulo']`; buttons "Explorar perfumes" and "Hablar con un asesor" (WhatsApp with `saludoAsesoria`); links to all brands from `marcasDe()`; block `id="visitanos"` with the address, `contacto.atencion`, and hours only if not null; email, Instagram and TikTok links; `logo.webp`; "Las marcas y los nombres de los perfumes pertenecen a sus titulares."; the build year. External links use `rel="noopener"`.
- `TarjetaProducto.astro` (`{ producto: Producto; prioridad?: 'alta' | 'normal' | 'diferida' }`, default `diferida`): `<article data-producto={slug}>` with exactly one link, on the name inside an `<h2>` or `<h3>` (prop `nivel: 2 | 3`), stretched over the card with `::after`. Photo 4:5; brand in uppercase mono; serif name; "Eau de Parfum · Familia" (only the concentration when `familia` is null); sizes; `textoPrecio()`; and the state label if no variant is available. Image: `<Image>` with `widths={[240, 400, 600, 800]}`, `sizes="(max-width: 700px) 46vw, (max-width: 1100px) 31vw, 23vw"`, `alt={altProducto(producto)}`. `alta` sets `priority`; `normal` sets `loading="eager"`; `diferida` sets `loading="lazy"`.
- `RejillaProductos.astro` (`{ productos: Producto[]; nivel?: 2 | 3; primeraVisible?: boolean }`): `<ul role="list">` with 2, 3 or 4 columns at the same breakpoints. With `primeraVisible`, the first card is `alta` and the next three `normal`.
- `Migas.astro`: `<nav aria-label="Ruta de navegación"><ol>`; the last item is plain text with `aria-current="page"`.

- [ ] **Step 6: Pages**

- `/` (provisional until Phase 3): `h1` from `contenido['hero.lead']`, `marca.descripcion`, a link to the catalog, and a "Destacados" section with `destacados(productos, 8)`.
- `/perfumes/`: label "Catálogo", `h1` from `contenido['catalogo.titulo']`, "147 perfumes" computed from the data, breadcrumbs, and the complete grid with no pagination.
- `/perfumes/[slug]/`: `getStaticPaths` passes the product as a prop. Two columns from 900 px (photo left, `priority`, `widths={[400, 600, 800]}`, `sizes="(max-width: 900px) 92vw, 45vw"`); one column below. Order: breadcrumbs (Inicio, Perfumes, Marca, Nombre), brand linked to its page, `h1` with only the name, chips (concentration, family if any, gender, category), `textoPrecio()`, description, then one row per variant with size, state and, when there are several variants, its own price. Add a "Preguntar por WhatsApp" button: `saludoAgotado` when every variant is `Agotado`, otherwise `saludoConsulta`. Show "Notas olfativas" (Salida, Corazón, Fondo) and "Ocasiones" only when they have data. No "Agregar" button yet.
- `/marcas/[marca]/`: breadcrumbs (Inicio, Perfumes, Marca), `h1` with the brand name, product count, grid. Invent no brand text.
- `404.astro`: `noindex`, short message and link to the catalog.

Use temporary titles that are correct Spanish (for example `` `${nombre} de ${marca}` ``); Task 4 moves them to `seo.ts`.

- [ ] **Step 7: Layout, keyboard and accessibility tests**

`tests/e2e/paginas.spec.ts`:
```ts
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
  }
});

test('una ruta inexistente responde 404', async ({ page }) => {
  expect((await page.goto('/perfumes/no-existe/'))?.status()).toBe(404);
});
```

- [ ] **Step 8: Verify, compare and commit**

```bash
export PATH="/c/Users/Invitado/AppData/Local/nvm/v24.18.0:$PATH"
pnpm format && pnpm lint && pnpm check && pnpm test && pnpm build && pnpm test:e2e
```
Take screenshots of the catalog and the Khamrah page at 1440 and 390 px (save them outside the repo) and compare them with the reference: palette, fonts, card structure and two-column product page. Fix clear differences, except the features listed as out of scope.

```bash
git add -A && git commit -m "feat: add design system, catalog, product and brand pages

Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>"
```

---

## Task 4: SEO, sitemap y verificación final

**Files:**
- Create: `src/lib/seo.ts`, `src/components/JsonLd.astro`, `src/pages/robots.txt.ts`
- Modify: `src/layouts/Base.astro`, `src/pages/index.astro`, `src/pages/perfumes/index.astro`, `src/pages/perfumes/[slug].astro`, `src/pages/marcas/[marca].astro`, `docs/SPEC.md` (Fase 1 checkboxes)
- Test: `tests/unit/seo.test.ts`, `tests/e2e/seo.spec.ts`

**Interfaces:**
- Consumes: `DatosProducto`, `Miga`, `MarcaCatalogo`, `marcasDe`, `textoTamanos` from `src/lib/productos`; `Marca`, `Tienda` types from `src/lib/esquemas`; `marca`, `tienda` from `src/lib/config`; `__INDEXABLE__`.
- Produces:

```ts
export interface Meta { titulo: string; descripcion: string }
export function metaProducto(p: DatosProducto, m: Marca): Meta;
export function metaMarca(mc: MarcaCatalogo, m: Marca): Meta;
export function jsonLdProducto(p: DatosProducto, url: string, imagen: string): object;
export function jsonLdMigas(migas: Miga[], sitio: URL): object;
export function jsonLdTienda(m: Marca, t: Tienda, url: string, imagen: string): object;
export function serializarJsonLd(datos: object): string; // escapes "<" as \u003c
```
`Base.astro` gains optional props `imagen?: { url: string; ancho: number; alto: number; alt: string }` (default `src/assets/marca/og.jpg`, 1200×630) and `tipo?: 'website' | 'product'`.

- [ ] **Step 1: Write the failing unit tests**

`tests/unit/seo.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { marca, tienda } from '../../src/lib/config';
import type { Variante } from '../../src/lib/esquemas';
import type { DatosProducto } from '../../src/lib/productos';
import {
  jsonLdMigas, jsonLdProducto, jsonLdTienda, metaMarca, metaProducto, serializarJsonLd,
} from '../../src/lib/seo';

const v = (cambios: Partial<Variante> = {}): Variante => ({
  sku: 'X-100', ref: 'RE-900', ml: 100, precio: 170000, disponible: true, ...cambios,
});
const p = (variantes: Variante[]): DatosProducto => ({
  id: 'casa-prueba', slug: 'casa-prueba', marca: 'Casa', nombre: 'Prueba', categoria: 'Árabes',
  genero: 'Unisex', concentracion: 'Eau de Parfum', familia: null, descripcion: 'Texto.',
  notasSalida: [], notasCorazon: [], notasFondo: [], ocasiones: [], alias: [], busqueda: null,
  variantes, destacado: false, ordenEditorial: 1, fotoPendiente: false,
});
const url = 'https://ejemplo.test/perfumes/casa-prueba/';
const imagen = 'https://ejemplo.test/a.jpg';

describe('meta', () => {
  it('describes a product and a brand', () => {
    expect(metaProducto(p([v()]), marca)).toEqual({
      titulo: 'Prueba de Casa | Royal Essence',
      descripcion: 'Casa Prueba, Eau de Parfum de 100 ml. Texto.',
    });
    expect(metaMarca({ nombre: 'Casa', slug: 'casa', total: 1 }, marca)).toEqual({
      titulo: 'Perfumes Casa | Royal Essence',
      descripcion: '1 perfume de Casa en Royal Essence, con precio y disponibilidad.',
    });
    expect(metaMarca({ nombre: 'Casa', slug: 'casa', total: 2 }, marca).descripcion).toMatch(/^2 perfumes/);
  });
});

describe('jsonLdProducto', () => {
  it('creates one offer per priced variant', () => {
    expect(jsonLdProducto(p([v({ ml: 60, sku: 'X-60' }), v({ disponible: false })]), url, imagen)).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Casa Prueba',
      brand: { '@type': 'Brand', name: 'Casa' },
      image: [imagen],
      url,
      offers: [
        { '@type': 'Offer', sku: 'X-60', price: 170000, priceCurrency: 'COP', url, availability: 'https://schema.org/InStock' },
        { '@type': 'Offer', sku: 'X-100', availability: 'https://schema.org/OutOfStock' },
      ],
    });
  });
  it('omits offers without a price and unknown availability', () => {
    expect(jsonLdProducto(p([v({ precio: null })]), url, imagen)).not.toHaveProperty('offers');
    const datos = JSON.stringify(jsonLdProducto(p([v({ disponible: null })]), url, imagen));
    expect(datos).toContain('"offers"');
    expect(datos).not.toContain('availability');
  });
});

describe('other structured data', () => {
  it('numbers breadcrumbs with absolute URLs', () => {
    const migas = [{ nombre: 'Inicio', ruta: '/' }, { nombre: 'Perfumes', ruta: '/perfumes/' }];
    expect(jsonLdMigas(migas, new URL('https://ejemplo.test'))).toMatchObject({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Inicio', item: 'https://ejemplo.test/' },
        { '@type': 'ListItem', position: 2, name: 'Perfumes', item: 'https://ejemplo.test/perfumes/' },
      ],
    });
  });
  it('describes the store and hides unknown hours', () => {
    const datos = jsonLdTienda(marca, tienda, 'https://ejemplo.test/', imagen);
    expect(datos).toMatchObject({
      '@type': 'Store',
      name: 'Royal Essence',
      telephone: `+${tienda.whatsapp.numero}`,
      address: { '@type': 'PostalAddress', addressLocality: 'Bogotá', addressCountry: 'CO' },
    });
    expect(datos).not.toHaveProperty('openingHours');
  });
  it('cannot close the script tag', () => {
    const texto = serializarJsonLd({ a: '</script>' });
    expect(texto).not.toContain('<');
    expect(JSON.parse(texto)).toEqual({ a: '</script>' });
  });
});
```
Run `pnpm test`. Expected: FAIL, module `seo` not found.

- [ ] **Step 2: Implement `src/lib/seo.ts`**

`Product` includes `description`, and `sku` only when there is one variant. Leave out item condition, reviews, ratings, shipping and return policy, because nobody has supplied them. `Store` includes `streetAddress`, `email`, `image`, `url` and `sameAs` (the full Instagram and TikTok URLs, `https://www.instagram.com/<user>` and `https://www.tiktok.com/@<user>`). Run `pnpm test`. Expected: PASS.

- [ ] **Step 3: Write the failing e2e test**

`tests/e2e/seo.spec.ts`:
```ts
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { ProductoFuente } from '../../src/lib/esquemas';
import { marcasDe } from '../../src/lib/productos';

const sitio = 'http://localhost:4321';
const productos = JSON.parse(readFileSync('src/content/productos.json', 'utf8')) as ProductoFuente[];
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
```
Run `pnpm build && pnpm test:e2e seo`. Expected: FAIL on canonical, JSON-LD and robots.txt.

- [ ] **Step 4: Wire SEO into the layout and pages**

- `Base.astro`: canonical `new URL(Astro.url.pathname, Astro.site)` (omit it on pages with `noindex`), `og:title`, `og:description`, `og:url`, `og:type`, `og:locale` `es_CO`, `og:site_name`, `og:image` with width, height and alt, `twitter:card` `summary_large_image`, and `<link rel="sitemap" href="/sitemap-index.xml">`.
- Product page: `getImage({ src: producto.imagenes[0], format: 'jpg', width: 800 })` for Open Graph and JSON-LD, made absolute with `new URL(img.src, Astro.site)`. WebP is avoided there because some link previews do not support it.
- `JsonLd.astro` (`{ datos: object }`): `<script type="application/ld+json" is:inline set:html={serializarJsonLd(datos)} />`. Place it in the `head` slot. Reuse the same `migas` array for `Migas` and `jsonLdMigas`.
- Titles: home `marca.tituloPagina`; catalog "Perfumes árabes | Royal Essence", with the description `` `${total} perfumes árabes de ${marcas} casas, con precio y disponibilidad.` `` from real counts.
- `robots.txt.ts`: `User-agent: *`, `Allow: /`, and the absolute sitemap URL. Do not add `Disallow` in test environments: crawlers must be able to read the pages to see `noindex`.

Run `pnpm build && pnpm test:e2e`. Expected: PASS.

- [ ] **Step 5: Verify a production build**

`ejemplo.test` is a stand-in, since the domain is still pending.
```bash
export PATH="/c/Users/Invitado/AppData/Local/nvm/v24.18.0:$PATH"
SITE_URL=https://ejemplo.test PERMITIR_INDEXACION=true pnpm build --outDir dist-prod
grep -rl 'noindex' dist-prod --include='*.html'      # only dist-prod/404.html
grep -rl 'localhost' dist-prod --include='*.html' --include='*.xml' --include='*.txt'   # nothing
grep -o '<loc>' dist-prod/sitemap-0.xml | wc -l       # 168 = 147 products + 19 brands + 2
PERMITIR_INDEXACION=true pnpm build --outDir dist-prod   # must fail and mention SITE_URL
```

- [ ] **Step 6: Lighthouse on mobile**

Rebuild `dist-prod` with the first command above. Start `pnpm preview --outDir dist-prod` in the background, then run:
```bash
export PATH="/c/Users/Invitado/AppData/Local/nvm/v24.18.0:$PATH"
mkdir -p test-results
for r in "" "perfumes/" "perfumes/lattafa-khamrah/"; do
  pnpm dlx lighthouse "http://localhost:4321/$r" --quiet --chrome-flags="--headless=new" \
    --only-categories=performance,accessibility,seo --output=json --output-path=./test-results/lh.json
  node -e 'const r=JSON.parse(require("fs").readFileSync("test-results/lh.json","utf8"));console.log(process.argv[1]||"/",...Object.values(r.categories).map(c=>c.id+"="+Math.round(c.score*100)),"LCP="+r.audits["largest-contentful-paint"].displayValue,"CLS="+r.audits["cumulative-layout-shift"].displayValue)' "$r"
done
```
Targets: performance ≥ 90, accessibility ≥ 95, SEO ≥ 95, LCP < 2.5 s, CLS < 0.1. The canonical audit may complain because the canonical host (`ejemplo.test`) differs from localhost; report that one instead of "fixing" it. If performance misses the target, check image `sizes`, priority and font preloads first. On Windows, Lighthouse can exit with an `EPERM` error while deleting its temporary folder after writing the report; the report is still valid. Stop only the preview process you started.

- [ ] **Step 7: Close the phase and commit**

Tick the Fase 1 checkboxes in `docs/SPEC.md`, only for items that were verified.
```bash
export PATH="/c/Users/Invitado/AppData/Local/nvm/v24.18.0:$PATH"
pnpm format && pnpm lint && pnpm check && pnpm test && pnpm build && pnpm test:e2e
git add -A && git commit -m "feat: add per-page SEO, structured data and sitemap

Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>"
```
Report the test totals, the Lighthouse numbers and screenshots of the home, catalog, brand and product pages at 1440 and 390 px. Then stop: the user reviews the phase before Phase 2. Do not push.

---

## Spec Coverage

| SPEC, Fase 1 | Task |
|---|---|
| Proyecto, tokens, layout, header, footer | 1, 3 |
| Esquema de producto e importación | 2 |
| Página HTML por producto y marca | 3 |
| Title, description, canonical, Open Graph | 4 |
| JSON-LD `Product`/`Offer`, `BreadcrumbList`, `Store` | 4 |
| Sitemap; `noindex` solo en pruebas | 1, 4 |
| Aceptación sin JavaScript | 3 (`sin-js.spec.ts`) |
