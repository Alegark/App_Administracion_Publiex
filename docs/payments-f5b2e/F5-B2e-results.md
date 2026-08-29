# F5-B2e — Resultados y handoff de recibos privados

Fecha: 2026-08-26

## Objetivo del corte

Cerrar la emisión privada de un recibo desde un pedido, conservando un
snapshot inmutable de cliente, líneas, descuentos, totales y saldo. El corte
incluye el contrato, la migración Turso, el repositorio transaccional, las
rutas privadas y el preview responsive con impresión del navegador a PDF.

No se modificó la web pública, staging, Turso remoto, R2, secretos,
infraestructura, correo ni WhatsApp.

## Verificación local

`pnpm.cmd check` — OK fuera del sandbox por el bloqueo de Windows
`spawn EPERM` al iniciar procesos hijos de Vitest.

- Estructura: 21 rutas requeridas.
- Lint: 0 errores; queda únicamente el warning preexistente
  `react-refresh/only-export-components` en
  `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`.
- Formato: OK.
- TypeScript: OK en los cinco paquetes.
- Tests: 24 `api-contract`, 10 `domain`, 17 `ui`, 193 `admin-ui` y 142
  `api-worker` (386 en total).
- Build: Vite y `wrangler deploy --dry-run` OK; 35 archivos de assets,
  329.57 KiB de upload total y 50.82 KiB gzip.
- Bundle: 3 archivos sin marcadores de secretos.

## Revisión local de UI

- El shell local se abrió en `http://127.0.0.1:5173/` mediante el navegador
  integrado.
- La vista no autenticada mostró `Sin conexión`, `Sesión no validada` y el
  estado seguro de error del módulo Pedidos.
- En el viewport disponible de 1280×720, `scrollWidth` coincidió con el ancho
  interno (1280 px), sin overflow horizontal.
- La prueba estática de `ReceiptPreview` verifica logo PUBLIEX, número de
  documento, dirección, encabezados `Cantidad`/`Precio`/`Descuento`/`Total`,
  valores monetarios y acción `Imprimir / PDF`.
- No se afirma un smoke autenticado ni una apertura end-to-end del preview en
  navegador: la sesión local no está validada y el Worker local no estaba
  sirviendo datos de Turso.

## Criterios cubiertos

- `GET /api/v1/orders/{id}/receipts` devuelve el último recibo privado o un
  error seguro `NOT_FOUND`.
- `POST /api/v1/orders/{id}/receipts` requiere identidad, cuerpo allowlist,
  `Idempotency-Key` UUID y valida que el pago opcional pertenezca al pedido.
- La secuencia `receipt` es independiente, transaccional y devuelve `ETag`
  con el número humano; repetir la misma clave reproduce el snapshot sin
  consumir otra secuencia.
- `receipts` y `receipt_items` conservan datos históricos sin recalcular
  precios actuales ni guardar binarios/Base64. Los cambios de R2 y selección
  de imágenes permanecen en una fase posterior.
- `ReceiptPreview` presenta columnas fijas y numéricas alineadas, logo
  Publiex, dirección opcional, estado, totales, pagado y pendiente; el botón
  `Imprimir / PDF` usa el diálogo de impresión del navegador sin generar un
  archivo remoto.
- La documentación de recursos ahora refleja `GET/POST /orders/{id}/receipts`.

## Fuera de alcance y rollback

- No se implementan generación server-side de PDF, selección de imagen de
  catálogo, subida/copia a R2, email, WhatsApp, migraciones remotas,
  despliegue, Access, secretos ni cambios en la web pública.
- El rollback es local: retirar los archivos exclusivos de F5-B2e y revertir
  sus referencias, preservando los cambios previos de F5-B2d que comparten el
  árbol de trabajo. No hubo cambios de datos remotos.

## Estado de entrega

F5-B2e queda verificado en local y listo para revisión/integración. No hay
commit, push ni deploy en este corte.

## Próximo handoff

El siguiente corte debe definir, con aprobación separada de infraestructura,
la selección de imagen y el artefacto PDF persistible sobre R2. Email y
WhatsApp deben seguir como integraciones independientes. El próximo agente
debe reutilizar `ReceiptRepository`, `orderReceiptEndpoint` y
`ReceiptPreview`; no crear otra tabla, secuencia ni flujo de recibo paralelo.
