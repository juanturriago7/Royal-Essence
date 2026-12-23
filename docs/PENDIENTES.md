# Datos pendientes del cliente

Nada de esto se inventa. Mientras falte, el sitio lo muestra como pendiente u oculta la sección.

## Antes de publicar

- [ ] Dominio
- [ ] Política de envíos (tarifas, cobertura, tiempos)
- [ ] Política de cambios
- [ ] Garantía
- [ ] Medios de pago
- [ ] Horario de la tienda
- [ ] Razón social, NIT, correo y teléfono legales
- [ ] Finalidades del tratamiento de datos (`finalidades` en `src/config/legal.json`)
- [ ] Derechos del titular y cómo ejercerlos (`derechos`, mismo archivo)
- [ ] Ley aplicable (`leyAplicable`, mismo archivo)
- [ ] Textos legales revisados (privacidad, términos, envíos y cambios). Para aprobarlos (`aprobado: true`) deben estar llenos todos los campos de `legal.json` y las cuatro condiciones de `tienda.json`
- [ ] ID de Google Tag Manager (`src/config/medicion.json`) y de Meta Pixel (se configura dentro de GTM, no en el sitio)

## Catálogo

- [ ] Familia olfativa y ocasiones de 86 productos (lista en `docs/reporte-catalogo.md`)
- [ ] Notas de 115 productos
- [ ] Precio de 2 variantes
- [ ] Foto definitiva de 4 productos: Mahd Al Dhahab y Uhud (Arabiyat Prestige), Hawas Verde y Hawas Pink (Rasasi)
- [ ] Opcional: fotos originales y `catalogo.csv`

## Comercial

- [ ] Aprobar promociones (las tres del demo están marcadas como muestra). Para aprobar una se cambia `aprobada` a `true` y `muestra` a `false`; con solo uno de los dos el build falla. Una promoción aprobada no puede tener `cupos`: un sitio estático no puede contar usos
- [ ] Reseñas reales
- [ ] Proveedor de boletín (el boletín se retiró del sitio hasta tener uno)

## Infraestructura

- [ ] Conectar el repositorio a Cloudflare Pages
- [ ] Definir SITE_URL y PERMITIR_INDEXACION=true en el entorno Production de Cloudflare
