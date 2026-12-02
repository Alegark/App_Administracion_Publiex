# PDF bajo demanda Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Garantizar que los PDFs generados de cotizaciones y recibos solo existan durante la descarga, impresión o entrega solicitada, mientras que los datos comerciales y snapshots permanecen persistidos.

**Architecture:** El navegador seguirá construyendo el PDF desde el snapshot inmutable mediante el generador existente, creando un Blob temporal y revocando su URL después de descargarlo. La UI dejará de ofrecer persistencia de PDFs. El Worker conservará durante una transición las rutas de lectura/retirada de artefactos históricos, pero rechazará cualquier POST nuevo con un contrato HTTP 410 antes de leer multipart, tocar R2 o escribir Turso.

**Tech Stack:** React 19, TypeScript, Vite/Vitest, Cloudflare Workers, Turso/libSQL, R2, contratos compartidos `@publiex/api-contract`.

**Spec:** `SPECS.md`, sección 16 y sección 27; `docs/STYLE.md`, secciones 50–51; `ROADMAP.md`, estado F5-B2f.

## Global Constraints

- Los snapshots comerciales son la fuente para regenerar un PDF y no se guardan Base64 ni binarios PDF en Turso.
- R2 conserva imágenes y media de catálogo; no se crean nuevos objetos PDF desde la aplicación.
- El navegador nunca recibe claves R2 ni credenciales; las rutas históricas siguen mediadas por Access y el Worker.
- No se elimina la migración histórica `0027_document_files` ni filas/objetos remotos en este corte.
- Toda mutación nueva debe conservar contrato de error uniforme, idempotencia donde corresponda y auditoría existente.
- Producción permanece sin cambios; el deploy de staging requiere una aprobación operativa separada.

---

### Task 1: Contrato y rechazo seguro de nuevas cargas PDF

**Files:**
- Modify: `packages/api-contract/src/api-errors.ts`
- Modify: `apps/api-worker/src/index.ts:2248-2600`
- Modify: `apps/api-worker/src/index.test.ts:4020-4118`
- Test: `packages/api-contract/src/index.test.ts`

**Interfaces:**
- Consumes: `errorResponse`, `verifyAccessRequest`, `DOCUMENT_FILES_ENDPOINT`, repositorio histórico de `document_files`.
- Produces: código `DOCUMENT_PERSISTENCE_DISABLED` y respuesta autenticada `410` para POST de `/api/v1/documents/{quote|receipt}/{id}/files`.

- [ ] **Step 1: Write the failing test**

Añadir al grupo de errores del contrato un caso que acepte el código nuevo:

```ts
expect(
  isApiErrorBody({
    error: {
      code: "DOCUMENT_PERSISTENCE_DISABLED",
      message: "Los PDFs se generan al descargarlos; su almacenamiento ya no está disponible.",
      request_id: "request-1",
    },
  }),
).toBe(true);
```

Reemplazar el caso de subida del Worker por una expectativa de `410`, conservar el caso sin Access con `401`, y comprobar que `puts` queda vacío. Sembrar después un registro histórico directamente en `document_files` para mantener cubiertos GET, `/content` y DELETE sin usar POST.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @publiex/api-contract test -- api-contract/src/index.test.ts && pnpm --filter @publiex/api-worker test -- src/index.test.ts`

Expected: FAIL porque el código no reconoce `DOCUMENT_PERSISTENCE_DISABLED` y el POST actual devuelve `201`.

- [ ] **Step 3: Write minimal implementation**

Agregar `DOCUMENT_PERSISTENCE_DISABLED` a `API_ERROR_CODES`, al tipo de `errorResponse`, y devolver:

```ts
return errorResponse(
  "DOCUMENT_PERSISTENCE_DISABLED",
  "Los PDFs se generan al descargarlos; su almacenamiento ya no está disponible.",
  requestId,
  410,
);
```

La guardia debe ejecutarse únicamente después de validar que la ruta es una colección válida de `quote` o `receipt`, pero antes de exigir `executor`, parsear `request.formData`, crear una clave de idempotencia efectiva, llamar R2 o insertar en Turso. Mantener intactas las ramas GET, GET `/content`, DELETE y la reconciliación para filas históricas.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @publiex/api-contract test -- api-contract/src/index.test.ts && pnpm --filter @publiex/api-worker test -- src/index.test.ts`

Expected: PASS; POST autenticado devuelve `410`, no consume el multipart ni llama `put`, y las rutas históricas siguen funcionando.

- [ ] **Step 5: Commit**

```bash
git add packages/api-contract/src/api-errors.ts packages/api-contract/src/index.test.ts apps/api-worker/src/index.ts apps/api-worker/src/index.test.ts
git commit -m "feat: disable new persisted pdf uploads"
```

### Task 2: Retirar persistencia de la experiencia de preview

**Files:**
- Modify: `apps/admin-ui/src/features/quotes/QuotePreview.tsx`
- Modify: `apps/admin-ui/src/features/orders/ReceiptPreview.tsx`
- Modify: `apps/admin-ui/src/features/quotes/QuoteDetailPage.test.tsx`
- Modify: `apps/admin-ui/src/features/orders/OrderDetailPage.test.tsx`
- Delete: `apps/admin-ui/src/features/documents/DocumentFilesPanel.tsx`
- Delete: `apps/admin-ui/src/features/documents/DocumentFilesPanel.test.tsx`
- Delete: `apps/admin-ui/src/features/documents/document-files-api.ts`
- Delete: `apps/admin-ui/src/features/documents/document-files-api.test.ts`
- Delete: `apps/admin-ui/src/features/documents/document-files.css`

**Interfaces:**
- Consumes: `downloadQuotePdf`, `downloadReceiptPdf`, `QuoteReferenceImages`, snapshots de quote/receipt.
- Produces: previews sin botón ni panel de persistencia; descarga local etiquetada como `Descargar PDF`/`Guardar PDF` y generación en memoria conservada.

- [ ] **Step 1: Write the failing test**

Actualizar las pruebas de preview para exigir que el HTML conserve `Exportar PDF`/`Guardar PDF` e `Imprimir / PDF`, pero no contenga `Guardar en documentos`, `Documentos guardados` ni `Retirar`. En el detalle de cotización, mantener la apertura de preview y cambiar la expectativa a `Descargar PDF` si se adopta esa etiqueta común.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @publiex/admin-ui test -- src/features/orders/OrderDetailPage.test.tsx src/features/quotes/QuoteDetailPage.test.tsx`

Expected: FAIL porque ambos previews todavía renderizan la acción y el panel antiguos.

- [ ] **Step 3: Write minimal implementation**

Eliminar imports, estados, funciones `saveDocumentPdf`, mensajes y nodos de `DocumentFilesPanel`. Mantener `downloadQuotePdf`/`downloadReceiptPdf`, la protección contra doble clic, `Generando PDF…`, manejo de error accesible, impresión y selección temporal de referencias. Ajustar el texto de error a “No se pudo generar el PDF.” cuando corresponda.

Eliminar los módulos de UI de documentos y sus pruebas únicamente después de comprobar que no tienen otros consumidores con `rg`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @publiex/admin-ui test -- src/features/orders/OrderDetailPage.test.tsx src/features/quotes/QuoteDetailPage.test.tsx && pnpm --filter @publiex/admin-ui typecheck`

Expected: PASS; ningún preview realiza `fetch` de documentos y los PDFs siguen disponibles bajo demanda.

- [ ] **Step 5: Commit**

```bash
git add apps/admin-ui/src/features/quotes/QuotePreview.tsx apps/admin-ui/src/features/orders/ReceiptPreview.tsx apps/admin-ui/src/features/quotes/QuoteDetailPage.test.tsx apps/admin-ui/src/features/orders/OrderDetailPage.test.tsx
git add -u apps/admin-ui/src/features/documents
git commit -m "refactor: generate preview pdfs on demand"
```

### Task 3: Alinear especificación, estilo, roadmap y decisión arquitectónica

**Files:**
- Modify: `SPECS.md:981-1012,1608-1639`
- Modify: `docs/STYLE.md:1481-1543`
- Modify: `docs/design/UI_UX_BLUEPRINT.md:589-651`
- Modify: `ROADMAP.md:46-55,598-606,996-997,1384-1396`
- Create: `docs/decisions/0014-pdf-generation-on-demand.md`
- Create: `docs/verification/2026-09-01-f5b2f-pdf-on-demand-local.md`

**Interfaces:**
- Consumes: comportamiento implementado en Tasks 1–2 y evidencia histórica de F5-B2f-online.
- Produces: decisión explícita de no persistencia para PDFs nuevos, transición documentada de `document_files` y criterios de verificación/rollback.

- [ ] **Step 1: Write the failing documentation checks**

Usar `rg` para localizar afirmaciones vigentes de `Guardar en documentos` y exigir que el estado actual diferencie “histórico/compatibilidad” de “flujo nuevo bajo demanda”.

- [ ] **Step 2: Run check to verify it fails**

Run: `rg -n "Guardar en documentos|persistencia del PDF|panel de documentos" SPECS.md docs/STYLE.md ROADMAP.md`

Expected: aparecen afirmaciones que presentan la persistencia como flujo actual.

- [ ] **Step 3: Write minimal implementation**

Documentar que datos, snapshots e importes se conservan en Turso; el PDF se genera temporalmente para descargar, imprimir o entregar y el archivo descargado por el usuario no es almacenamiento de la aplicación. Marcar `0027` y rutas GET/DELETE como compatibilidad para artefactos históricos, bloquear POST nuevo, y dejar la purga masiva para un corte con inventario remoto. Mantener las verificaciones históricas fechadas, aclarando que prueban el comportamiento anterior.

- [ ] **Step 4: Run check to verify it passes**

Run: `rg -n "DOCUMENT_PERSISTENCE_DISABLED|bajo demanda|artefactos históricos|Guardar en documentos" SPECS.md docs/STYLE.md ROADMAP.md docs/decisions/0014-pdf-generation-on-demand.md docs/verification/2026-09-01-f5b2f-pdf-on-demand-local.md`

Expected: el flujo vigente habla de generación bajo demanda y las menciones de persistencia quedan explícitamente históricas o de compatibilidad.

- [ ] **Step 5: Commit**

```bash
git add SPECS.md docs/STYLE.md ROADMAP.md docs/decisions/0014-pdf-generation-on-demand.md docs/verification/2026-09-01-f5b2f-pdf-on-demand-local.md
git commit -m "docs: decide on-demand pdf generation"
```

### Task 4: Verificación integrada y cierre local

**Files:**
- Test: `apps/admin-ui/src/features/quotes/quote-pdf.test.ts`
- Test: `apps/admin-ui/src/features/orders/receipt-pdf.test.ts`
- Test: `apps/api-worker/src/document-reconciliation-schedule.test.ts`
- Modify: `docs/verification/2026-09-01-f5b2f-pdf-on-demand-local.md`

**Interfaces:**
- Consumes: generadores PDF, guardia 410, reconciliación histórica y snapshots.
- Produces: evidencia reproducible de que la descarga funciona y no genera escrituras nuevas.

- [ ] **Step 1: Write the failing test**

Añadir o ajustar aserciones para que `downloadQuotePdf` y `downloadReceiptPdf` creen/revoquen el Blob sin `fetch`, y que el Worker de POST no llame `mediaStore.put` ni inserte filas. Mantener la prueba de que el cron procesa tombstones históricos sin prometer cola vacía.

- [ ] **Step 2: Run focused verification**

Run: `pnpm --filter @publiex/admin-ui test -- src/features/quotes/quote-pdf.test.ts src/features/orders/receipt-pdf.test.ts && pnpm --filter @publiex/api-worker test -- src/document-reconciliation-schedule.test.ts`

Expected: PASS.

- [ ] **Step 3: Run full repository gates**

Run: `pnpm check`

Expected: PASS en estructura, lint, formato, typecheck, tests, inventario, build y escaneo del bundle.

- [ ] **Step 4: Commit verification evidence**

```bash
git add docs/verification/2026-09-01-f5b2f-pdf-on-demand-local.md
git commit -m "test: verify pdf generation remains transient"
```

## Rollback

Revertir los commits de este corte reactiva la UI y el POST anterior sin cambiar migraciones ni borrar filas/objetos. No ejecutar limpieza remota como parte del rollback. Cualquier deploy de staging debe revisarse por separado y no implica producción.
