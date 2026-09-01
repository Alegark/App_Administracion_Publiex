# Verificación local F5-B2h — referencias visuales del presupuesto

Fecha: 2026-08-31  
Entorno: workspace local, sin cambios en staging ni producción.

## Alcance

El preview de cotizaciones ahora permite:

- consultar la media `ready` de los productos incluidos mediante las rutas
  privadas existentes del Worker;
- seleccionar hasta cuatro imágenes para una cotización;
- adjuntar una imagen autorizada de forma temporal, con los límites de imagen
  del catálogo (formatos AVIF/GIF/JPEG/PNG/WebP y 5 MiB);
- incluir las referencias seleccionadas en una segunda página A4 del PDF;
- omitir una imagen que no pueda cargarse sin invalidar el PDF principal.

La selección vive solo mientras el preview está abierto. El archivo local no se
convierte en media de producto ni se persiste en Turso/R2; si el usuario ejecuta
`Guardar en documentos`, solo se guarda el PDF resultante mediante el flujo
existente.

## Evidencia automática

- `vitest.CMD run --pool=threads --maxWorkers=1 apps/admin-ui/src/features/quotes/quote-pdf.test.ts apps/admin-ui/src/features/quotes/QuoteReferenceImages.test.tsx apps/admin-ui/src/features/quotes/QuoteDetailPage.test.tsx` → 3 archivos, 9/9 pruebas.
- `pnpm.cmd check` → estructura (21 rutas), lint, formato, typecheck, 675
  pruebas del workspace, 2 pruebas del manifest, builds (Vite y Wrangler
  dry-run) y `scan:bundle` sin marcadores de secretos.
- El PDF focal confirmó `pageCount=2`, el título `Referencias visuales` y el
  nombre de la referencia en el contenido serializado.

Las pruebas de la vista previa mockean la consulta de documentos guardados; no
abren conexiones de red reales ni dependen de un puerto local disponible.

## Revisión responsive

Se levantó temporalmente Vite en `127.0.0.1:5173` y se midió el DOM renderizado
sin sesión/API local:

- 1280×720: `scrollWidth=1280`, sin overflow horizontal;
- 393×852: `scrollWidth=393`, sin overflow horizontal.

El API local no estaba levantado (los estados visibles fueron `Sin conexión` y
`Sesión no validada`), por lo que no se afirma un smoke autenticado del preview
ni de las rutas privadas en este documento. El selector tiene pruebas de
renderizado/interacción y CSS de una y dos columnas; la inspección autenticada
queda para el smoke de staging correspondiente.

## Límites y rollback

- No se añadió migración, endpoint, binding, secreto ni proveedor externo.
- No se cambiaron snapshots, totales, secuencias ni documentos comerciales.
- El rollback local consiste en retirar `QuoteReferenceImages`, las opciones de
  referencias del renderer y sus estilos/pruebas; no requiere revertir datos.
- La selección persistente de portada, la reconciliación masiva y la migración
  remota de objetos siguen siendo gates separados de F4/F5.
