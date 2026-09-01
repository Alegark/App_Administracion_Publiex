# Verificación local — F5-B2g-PDF

Fecha: 2026-08-31  
Entorno: workspace local, sin despliegue ni escrituras remotas  
Alcance: vista previa y exportación local de presupuestos desde el snapshot
inmutable de una cotización.

## Cambios comprobados

- El detalle de cotización ofrece `Vista previa PDF` sin cambiar el estado del
  documento.
- La vista previa mantiene la composición de recibos Publiex, con logo/fallback,
  cliente, vigencia, fecha, estado, dirección, tabla alineada de producto,
  categoría, cantidad, precio, descuento y total.
- El resumen incluye subtotal, descuento general, IVA cuando corresponde y
  total; las condiciones, forma de pago, entrega y notas se muestran en un
  bloque separado.
- `Exportar PDF` genera un PDF 1.4 A4 determinista desde el snapshot, con nombre
  `presupuesto-{numero}.pdf`; no consulta el catálogo ni persiste el artefacto
  en Turso/R2.
- `Imprimir / PDF` conserva el documento como única superficie visible al
  imprimir. Los enlaces de correo y WhatsApp solo aparecen con datos válidos.
- La barra de acciones mantiene un eje compacto en escritorio, usa una grilla
  de dos columnas en tablet y se apila a una columna en móvil; cada control
  conserva un target táctil mínimo de 44 px. La tabla conserva scroll
  horizontal interno sin desbordar el modal.

## Verificación ejecutada

```text
pnpm.cmd --filter @publiex/admin-ui typecheck                         PASS
pnpm.cmd --filter @publiex/admin-ui test -- --run ...                PASS
  58 archivos, 314 pruebas
pnpm.cmd format:check                                                PASS
pnpm.cmd check                                                        PASS
  api-contract: 13 archivos / 61 pruebas
  domain: 1 archivo / 10 pruebas
  ui: 1 archivo / 17 pruebas
  admin-ui: 58 archivos / 314 pruebas
  api-worker: 29 archivos / 246 pruebas
  manifest: 2 pruebas
  builds, Wrangler dry-run y escaneo del bundle: PASS
```

## Smoke de navegador local

La aplicación se abrió en `http://127.0.0.1:5173/` sin autenticación para
comprobar el shell y sus límites de viewport. No se encontraron errores ni
avisos de consola:

```text
1280x720  bodyScrollWidth=1280  clientWidth=1280  PASS
393x852   bodyScrollWidth=393   clientWidth=393   PASS
```

La vista autenticada de una cotización requiere una sesión local válida; por
eso este smoke no inventa datos ni afirma una exportación end-to-end desde
Worker.

El build conserva el aviso preexistente de un chunk JavaScript de más de
500 kB; no impide la compilación ni introduce marcadores de secretos.

## Límites y siguiente paso

Este corte es local. No guarda PDFs, imágenes de referencia ni portada en R2,
no añade endpoints ni migraciones y no envía correo/WhatsApp automáticamente.
La persistencia online del artefacto y la selección de imágenes R2 siguen
reservadas para `F5-B2f-online`, que requiere autorización operativa separada.
