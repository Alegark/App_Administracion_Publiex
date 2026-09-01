# Verificación local — F5-B2f-PDF

**Fecha:** 2026-08-28  
**Entorno:** integración local, sin despliegue  
**Alcance:** exportación descargable del recibo desde su snapshot inmutable

## Resultado

El preview de recibos genera un PDF 1.4 en formato A4 directamente en el
navegador. El documento mantiene la marca Publiex, encabezado y metadatos,
dirección opcional, columnas de producto/categoría/cantidad/precio/descuento/
total con ejes numéricos alineados, totales, saldo, pie y paginación para
recibos extensos. El nombre de archivo se normaliza para impedir rutas o
caracteres de control.

El exportador intenta incluir el logo disponible en la interfaz y usa un logo
vectorial determinista si la imagen no puede cargarse. La descarga se limita al
cliente: no escribe en Turso, no guarda Base64, no crea objetos R2 y no cambia
secuencias, pagos ni snapshots.

## Cambios comprobados

- `apps/admin-ui/src/features/orders/receipt-pdf.ts`: generador A4, carga de
  logo opcional, fallback vectorial, paginación y descarga segura.
- `apps/admin-ui/src/features/orders/ReceiptPreview.tsx`: acción `Guardar PDF`,
  estado de generación y alerta accesible para errores.
- `apps/admin-ui/src/features/orders/receipt-preview.css`: barra flexible y
  presentación del error sin overflow.
- `apps/admin-ui/src/features/orders/receipt-pdf.test.ts`: cuatro pruebas de
  estructura/contenido, sanitización de nombre, paginación y límite fuera del
  navegador.

## Verificación ejecutada

```text
pnpm.cmd --filter @publiex/admin-ui test receipt-pdf.test.ts --pool=threads --no-file-parallelism --maxWorkers=1
4/4 tests passed

pnpm.cmd check
verify:structure: passed (21 paths)
lint: passed with one warning preexistente en CustomerDetailPage.tsx
format:check: passed
typecheck: passed
tests: 568 passed (11 contract, 1 domain, 1 ui, 49 admin-ui, 27 api-worker files)
build: passed; Vite y Wrangler dry-run completados
scan:bundle: passed (3 archivos sin marcadores de secretos)
```

El build conserva el aviso no bloqueante de tamaño de chunk de Vite. El único
warning de lint es el ya conocido de Fast Refresh en
`CustomerDetailPage.tsx:72`.

## Inspección del artefacto

Se creó un PDF temporal con un recibo de prueba, se validó como PDF 1.4 A4 con
`pdfinfo`, se rasterizó a PNG y se inspeccionó visualmente el encabezado,
columnas, totales y pie. El PDF y la imagen temporales se eliminaron después
de la inspección; no quedan artefactos de prueba en el repositorio.

## Límites y siguiente paso

Esta verificación no prueba una sesión autenticada ni un flujo remoto. La
persistencia del PDF, la elección de portada/imagen desde R2, la migración de
archivos, el proveedor de correo y el despliegue a staging siguen fuera de
este corte y requieren aprobación específica de infraestructura. El siguiente
corte es F5-B2f-online, con Worker/R2 y smoke controlado.

## Rollback

Eliminar el generador y su prueba, retirar el botón/estado de `ReceiptPreview`
y revertir las reglas añadidas a `receipt-preview.css`. Este corte no añade
migraciones, cambia contratos del Worker ni modifica datos remotos.
