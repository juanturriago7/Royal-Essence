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
    sitio: env['SITE_URL'] || env['CF_PAGES_URL'] || 'http://localhost:4321',
    indexable,
  };
}
