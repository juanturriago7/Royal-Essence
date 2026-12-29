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

## Datos que completa el cliente

| Dato                                                                    | Dónde                                        |
| ----------------------------------------------------------------------- | -------------------------------------------- |
| ID de Google Tag Manager (`gtmId`, formato `GTM-XXXXXXX`)               | `src/config/medicion.json`                   |
| Tarifas de envío por ciudad                                             | `envios.tarifas` en `src/config/tienda.json` |
| Políticas de envíos, cambios, garantía y medios de pago                 | `condiciones` en `src/config/tienda.json`    |
| Razón social, NIT, correo, teléfono, dirección y fecha de actualización | `src/config/legal.json`                      |
| Aprobación de los textos legales (`aprobado`)                           | `src/config/legal.json`                      |
| Aprobación de cada promoción (`aprobada`)                               | `src/content/promociones.json`               |

Con `aprobado: false` las páginas legales se muestran como borrador, con `noindex` y fuera del sitemap. Para aprobarlas hacen falta todos los campos de `legal.json` y las políticas de envíos y cambios; si falta alguno, el build falla y lo nombra. Al aprobarlas, hay que actualizar la lista de páginas con `noindex` en `.github/workflows/ci.yml`.

## Medición

Con `gtmId` en `null` no hay aviso de cookies ni se carga nada. Con un ID, Google Tag Manager solo se carga si el visitante acepta. El contenedor de GTM debe tener las etiquetas de GA4 y de Meta Pixel, activadas por los eventos `view_item`, `add_to_cart` y `begin_checkout`.
