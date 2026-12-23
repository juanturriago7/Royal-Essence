import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';
import legal from './src/config/legal.json';
import { resolverEntorno } from './src/lib/entorno';

const entorno = resolverEntorno(process.env);
// Drafts are noindex, so the sitemap leaves them out until they are approved.
const borradores = legal.aprobado ? [] : ['/privacidad/', '/terminos/', '/envios-y-cambios/'];

export default defineConfig({
  site: entorno.sitio,
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    preact(),
    sitemap({ filter: (pagina) => !borradores.includes(new URL(pagina).pathname) }),
  ],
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
