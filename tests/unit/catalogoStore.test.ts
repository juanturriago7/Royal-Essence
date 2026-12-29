import { afterEach, describe, expect, it, vi } from 'vitest';
import { $catalogo, cargarCatalogo } from '../../src/stores/catalogo';

const original = AbortSignal.timeout;

afterEach(() => {
  AbortSignal.timeout = original;
  vi.unstubAllGlobals();
});

describe('cargarCatalogo', () => {
  it('loads in browsers without AbortSignal.timeout (Safari before 16)', async () => {
    // @ts-expect-error simulating an older browser
    AbortSignal.timeout = undefined;
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ productos: [], promociones: [] })),
    );

    await cargarCatalogo();

    expect($catalogo.get().estado).toBe('listo');
  });
});
