# F4-A2 — diagnóstico remoto del listado de Productos

**Fecha:** 2026-08-31  
**Entorno:** staging personal (`publiex-admin.publiex.workers.dev`)  
**Tipo:** diagnóstico de solo lectura del bundle publicado y del flujo de media.

## Resultado

- La ruta publicada `/products` todavía renderiza el bundle anterior: las tarjetas
  contienen únicamente el icono de reserva dentro de `.product-card__media` y no
  un `<img>`. Por eso una portada lista en R2 no aparece en esa versión remota.
- La comprobación DOM autenticada y de solo lectura encontró 2 tarjetas, 0
  elementos `<img>` dentro de `.product-card__media`, 0 fallbacks con la clase
  nueva y un único `svg` de reserva por tarjeta. El resultado confirma que el
  problema observado es de promoción del bundle, no una indicación para
  eliminar o volver a cargar los archivos remotos.
- El código local corregido ya compone la URL privada
  `/api/v1/products/{productId}/media/{mediaId}/content`, conserva solo
  `cover_media` (id, ALT y dimensiones) y muestra un fallback accesible cuando
  no hay portada o la lectura falla.
- El editor local usa el `Modal` de Publiex para confirmar `Eliminar imagen`; no
  invoca `window.confirm` ni el diálogo nativo del navegador.

## Incidencia del diagnóstico

Durante la inspección de la versión remota se activó accidentalmente la acción
`Eliminar` sobre el fixture sintético `Smoke R2 Product`. Turso lo marcó
`pending_delete` y el objeto de staging dejó de estar disponible. No se tocó
producción ni se usaron datos de clientes; el smoke remoto necesita un fixture
sintético nuevo antes de repetirlo.

## Límites y siguiente paso

No se desplegó código ni se aplicaron migraciones en esta comprobación. Para
cerrar F4-A2 hay que desplegar el build local aprobado en staging, cargar una
nueva imagen sintética y verificar en navegador autenticado (escritorio y móvil)
la portada, el fallback y el `Modal` de eliminación. La carga del fixture y el
despliegue son acciones remotas separadas del cambio local.
