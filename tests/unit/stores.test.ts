import { setTestStorageKey, useTestStorageEngine } from '@nanostores/persistent';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  $aviso,
  $bolsa,
  $bolsaAbierta,
  agregar,
  cambiarCantidad,
  vaciar,
} from '../../src/stores/bolsa';
import { $catalogo, cargarCatalogo } from '../../src/stores/catalogo';
import { $ciudad } from '../../src/stores/envio';
import { $favoritos, alternarFavorito } from '../../src/stores/favoritos';

useTestStorageEngine();

beforeEach(() => {
  $ciudad.set('');
  $bolsa.set({});
  $favoritos.set([]);
  $bolsaAbierta.set(false);
  $aviso.set(null);
});

describe('bolsa', () => {
  it('opens the bag on the first item and only announces the next ones', () => {
    agregar('A-100');
    expect($bolsaAbierta.get()).toBe(true);
    expect($aviso.get()).toBeNull();

    $bolsaAbierta.set(false);
    agregar('B-100');
    expect($bolsaAbierta.get()).toBe(false);
    expect($aviso.get()?.sku).toBe('B-100');
  });
  it('announces the same product again with a new id', () => {
    agregar('A-100');
    agregar('A-100');
    const primero = $aviso.get()!.id;
    agregar('A-100');
    expect($aviso.get()!.id).not.toBe(primero);
  });
  it('counts a repeated SKU', () => {
    agregar('A-100');
    agregar('A-100');
    expect($bolsa.get()).toEqual({ 'A-100': 2 });
  });
  it('changes quantities and empties', () => {
    agregar('A-100');
    cambiarCantidad('A-100', 3);
    expect($bolsa.get()).toEqual({ 'A-100': 3 });
    cambiarCantidad('A-100', 0);
    expect($bolsa.get()).toEqual({});
    agregar('A-100');
    vaciar();
    expect($bolsa.get()).toEqual({});
  });
  it('treats stored values as untrusted', () => {
    for (const texto of ['{', 'null', '[1]', '"x"', '{"A-100":-1}', '{"A-100":{"precio":1}}']) {
      setTestStorageKey('re:bolsa', texto);
      expect($bolsa.get(), texto).toEqual({});
    }
    for (const texto of ['{', 'null', '{"a":1}', '"x"', '[1,null]']) {
      setTestStorageKey('re:favoritos', texto);
      expect($favoritos.get(), texto).toEqual([]);
    }
  });
  it('cuts an oversized stored city', () => {
    setTestStorageKey('re:ciudad', 'x'.repeat(5000));
    expect($ciudad.get().length).toBeLessThanOrEqual(80);
  });
});

describe('favoritos', () => {
  it('toggles a slug', () => {
    alternarFavorito('uno');
    alternarFavorito('dos');
    alternarFavorito('uno');
    expect($favoritos.get()).toEqual(['dos']);
  });
});

describe('catálogo', () => {
  it('asks once at a time and can retry after an error', async () => {
    const datos = { productos: [], promociones: [] };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('no', { status: 500 }))
      .mockResolvedValueOnce(Response.json(datos));
    vi.stubGlobal('fetch', fetch);

    expect($catalogo.get()).toEqual({ estado: 'inactivo' });
    const primera = Promise.all([cargarCatalogo(), cargarCatalogo()]);
    expect($catalogo.get()).toEqual({ estado: 'cargando' });
    await primera;
    expect(fetch).toHaveBeenCalledTimes(1);
    expect($catalogo.get()).toEqual({ estado: 'error' });

    await cargarCatalogo();
    expect($catalogo.get()).toEqual({ estado: 'listo', datos });
    await cargarCatalogo();
    expect(fetch).toHaveBeenCalledTimes(2);
    // A request that never answers has to end in the retry state.
    expect(fetch).toHaveBeenCalledWith('/datos/catalogo.json', {
      signal: expect.any(AbortSignal),
    });
    vi.unstubAllGlobals();
  });
});
