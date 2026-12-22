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
  it('treats empty URLs as missing', () => {
    expect(resolverEntorno({ SITE_URL: '', CF_PAGES_URL: 'https://abc.pages.dev' }).sitio).toBe(
      'https://abc.pages.dev',
    );
    expect(resolverEntorno({ SITE_URL: '', CF_PAGES_URL: '' }).sitio).toBe('http://localhost:4321');
  });
  it('rejects indexing without an https SITE_URL', () => {
    expect(() => resolverEntorno({ PERMITIR_INDEXACION: 'true' })).toThrow(/SITE_URL/);
    expect(() =>
      resolverEntorno({ PERMITIR_INDEXACION: 'true', SITE_URL: 'http://ejemplo.test' }),
    ).toThrow(/SITE_URL/);
  });
});
