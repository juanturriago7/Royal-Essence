# Royal-Essence

Tienda de perfumes estática hecha con Astro.

## Requisitos

- Node 24.18
- pnpm 11

## Scripts

| Comando         | Qué hace                                             |
| --------------- | ---------------------------------------------------- |
| `pnpm dev`      | Servidor de desarrollo                               |
| `pnpm build`    | Genera el sitio en `dist/`                           |
| `pnpm preview`  | Sirve el sitio generado                              |
| `pnpm check`    | Revisa los tipos                                     |
| `pnpm lint`     | ESLint y Prettier                                    |
| `pnpm format`   | Aplica Prettier                                      |
| `pnpm test`     | Pruebas unitarias                                    |
| `pnpm test:e2e` | Pruebas de extremo a extremo (requiere `pnpm build`) |
| `pnpm importar` | Importa el catálogo                                  |

Las pruebas de extremo a extremo usan Google Chrome instalado en local y Chromium en CI.

## Variables

- `SITE_URL`: dominio público del sitio.
- `PERMITIR_INDEXACION=true`: se define solo en el entorno Production de Cloudflare.

Ambas se leen del entorno del proceso, no de un archivo `.env`.
