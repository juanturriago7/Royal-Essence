# SPEC: Tienda de perfumes Royal Essence

Referencia visual y funcional: https://royal-essence-demo.pages.dev/ (revisada el 22-dic-2026).

## 0. Decisiones tomadas

- **Código fuente:** no lo tenemos. Se reconstruye desde cero. Hay permiso para usar catálogo, fotos, logo y textos del demo. El bundle no se copia.
- **Marca:** Royal Essence.
- **Cierre de venta:** solo WhatsApp, sin pasarela ni backend.
- **Envío:** el cliente indica la ciudad; el costo se muestra como "por confirmar". Las tarifas se activarán desde JSON.

### Consultar el sitio de referencia

Antes de planear cada fase y al comparar el resultado visual:

- Usar un navegador real. El catálogo carga con JavaScript.
- Revisar en 1440 px y 390 px: home, catálogo con filtros, recomendador, bolsa y una ficha (`/#/producto/lattafa-khamrah`).
- La animación de entrada dura varios segundos: usar "Saltar" o esperar.
- Solo mirar: no enviar pedidos por WhatsApp ni el formulario del boletín.
- Si el sitio no abre, avisar y no suponer cómo se ve.

## 1. Objetivo

Conservar la estética y el flujo de compra del demo, y convertirlo en una tienda publicable, indexable en Google, medible y fácil de administrar.

## 2. Qué se conserva

- Tema oscuro con dorado: fondo `#080808`, superficie `#1b1916`, texto `#f6f1e8`, acento `#dfb771`, texto secundario `#c1b8aa`.
- Tipografías: Cormorant Garamond (títulos), Inter Tight (texto), IBM Plex Mono (etiquetas).
- Hero con carrusel de frascos, catálogo con filtros, recomendador de 3 preguntas, bolsa lateral, favoritos y pedido por WhatsApp.
- Configuración separada del código (marca, tienda, contenido, promociones en JSON).

## 3. Stack

| Pieza | Elección |
|---|---|
| Lenguaje | TypeScript en modo estricto |
| Framework | Astro, salida estática |
| Interactividad | Preact, solo en islas |
| Estado compartido | Nano Stores con persistencia en `localStorage` |
| Estilos | CSS propio con variables y estilos por componente |
| Datos | JSON en content collections, validado con Zod |
| Imágenes | `astro:assets` (WebP/AVIF, tamaños y dimensiones) |
| Pruebas | Vitest y Playwright |
| Calidad | ESLint, Prettier y `astro check` antes de cada merge |
| Paquetes | Node.js LTS y pnpm |
| Hosting | Cloudflare Pages, deploy desde Git con vista previa por rama |

```
src/
  components/      componentes .astro
  islands/         componentes Preact .tsx
  content/         productos y promociones en JSON
  content.config.ts
  layouts/         plantilla base y SEO
  lib/             precios, promociones, mensaje de WhatsApp
  pages/           rutas
  stores/          bolsa y favoritos
  styles/          tokens y estilos globales
tests/             Vitest y Playwright
```

## 4. Rutas

| Ruta | Contenido |
|---|---|
| `/` | Home reducida |
| `/perfumes/` | Catálogo completo con filtros reflejados en la URL |
| `/perfumes/[slug]/` | Ficha de producto |
| `/marcas/[marca]/` | Página por marca |
| `/encuentra-tu-aroma/` | Recomendador |
| `/privacidad/`, `/terminos/`, `/envios-y-cambios/` | Legales |

No usar rutas con `#/` para contenido indexable.

## 5. Fases

### Fase 1. Base y SEO
- [x] Proyecto, tokens de diseño, layout, header y footer.
- [x] Esquema de producto e importación del catálogo.
- [x] Una página HTML real por producto y por marca.
- [x] Title, description, canonical y Open Graph propios por página.
- [x] JSON-LD: `Product` con `Offer`, `BreadcrumbList` y `Store`.
- [x] Sitemap con todas las rutas. `noindex` solo en entornos de prueba.

Aceptación: con JavaScript desactivado se ven nombre, precio, descripción e imagen de cualquier producto.

### Fase 2. Catálogo y compra
- [x] Buscador, orden y filtros con estado en la URL.
- [x] Si a un producto le falta familia olfativa, no desaparece sin aviso del recomendador ni de los filtros.
- [x] Bolsa persistente, promociones calculadas y mensaje de WhatsApp con referencia, cantidad y subtotal.
- [x] Datos de ciudad y costo de envío antes de abrir WhatsApp.
- [x] Botón "Agregar" fijo en la ficha móvil.

Aceptación: del catálogo al mensaje de WhatsApp en 3 toques o menos, a 390 px de ancho.

### Fase 3. Home y movimiento
- [x] Orden: hero, destacados, recomendador, ofertas, confianza (tienda física, envíos, reseñas reales), preguntas, contacto.
- [x] La home muestra 8 destacados y enlaza al catálogo.
- [x] Animación de entrada de 2 s como máximo, una vez por visitante, sin bloquear el contenido.
- [x] Mover "Anatomía" a la ficha de ese producto.
- [x] Resumir "Notas olfativas" a una pantalla.
- [x] Respetar `prefers-reduced-motion`.
- [x] El carrusel solo muestra productos que existen en el catálogo.

### Fase 4. Confianza, medición y legal
- [ ] Precio, envío, cambios y garantía visibles en la ficha.
- [ ] Reseñas: ocultar la sección mientras no haya reseñas reales.
- [ ] Eventos: `view_item`, `add_to_cart`, `begin_checkout` (clic en WhatsApp), con Google Analytics y Meta Pixel vía GTM.
- [ ] Consentimiento de cookies antes de cargar etiquetas de marketing.
- [ ] Boletín conectado a un proveedor real, o retirado.
- [ ] Textos legales revisados por el cliente o su abogado.

## 6. Criterios de calidad

- Lighthouse móvil: 90 o más en rendimiento, 95 o más en accesibilidad y SEO.
- LCP menor a 2,5 s y CLS menor a 0,1.
- Imágenes de producto con `alt` "Marca Nombre, ml", `width` y `height`.
- Áreas táctiles de 44 px como mínimo.
- Navegable con teclado: menú, filtros y bolsa.

## 7. Fuera de alcance por ahora

Cuentas de usuario, inventario en tiempo real y app móvil.

## 8. Forma de trabajo

Una fase por rama. Al terminar cada fase, correr build y pruebas, y mostrar el resultado antes de seguir. No inventar datos de producto, reseñas, precios ni políticas: dejarlos marcados como pendientes.
