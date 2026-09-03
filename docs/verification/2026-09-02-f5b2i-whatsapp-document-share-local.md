# Verificación local — F5-B2i compartir documentos por WhatsApp

**Fecha:** 2026-09-02
**Entorno:** workspace local, sin despliegue ni escrituras remotas
**Alcance:** facilitar la entrega manual de presupuestos y recibos desde sus
previews, manteniendo los PDF bajo demanda y fuera de la persistencia de la
aplicación.

## Cambios comprobados

- `QuotePreview` y `ReceiptPreview` muestran `Compartir por WhatsApp` solo
  cuando el snapshot contiene un teléfono que se puede normalizar a E.164.
- La acción genera el PDF en memoria al hacer clic. No crea filas de
  `document_files`, no sube objetos a R2 y no guarda el binario en Turso.
- Si el navegador admite compartir archivos, se entrega un `File` PDF temporal
  junto con un mensaje prellenado mediante `navigator.share`.
- Si no admite compartir archivos, se descarga el resultado ya generado y luego
  se abre `wa.me` con el número normalizado y el texto codificado. No se vuelve a
  construir el PDF para el fallback.
- La cancelación del selector nativo deja el documento sin descargar ni abrir
  un chat. Los errores de generación conservan el estado accesible de alerta.
- No se integra WhatsApp API, no se verifica la existencia de una cuenta y no se
  envía ningún mensaje automáticamente.

## Verificación ejecutada

```text
pnpm --filter @publiex/admin-ui test -- whatsapp-document.test.ts receipt-pdf.test.ts QuoteDetailPage.test.tsx OrderDetailPage.test.tsx
  69 archivos, 349 pruebas PASS
pnpm --filter @publiex/admin-ui typecheck
  PASS
pnpm check
  estructura, lint, formato y typecheck PASS
  api-contract: 14 archivos / 65 pruebas
  domain: 1 archivo / 10 pruebas
  ui: 2 archivos / 19 pruebas
  admin-ui: 69 archivos / 349 pruebas
  api-worker: 37 archivos / 290 pruebas
  manifest: 1 prueba
  builds, Wrangler dry-run y escaneo del bundle PASS
git diff --check
  PASS
```

El `Wrangler dry-run` mostró el aviso preexistente `EROFS` al intentar escribir
su log local y terminó sin realizar escrituras remotas. Vite mantuvo únicamente
el warning preexistente de un chunk mayor de 500 kB.

## Límites y rollback

Este corte es local y no cambia contratos, esquema, Worker, proveedores ni
infraestructura. El rollback consiste en revertir el commit del corte; no hay
datos remotos ni archivos generados de la aplicación que limpiar. La prueba
manual autenticada en staging y cualquier integración futura de WhatsApp API
requieren cortes y autorizaciones separados.
