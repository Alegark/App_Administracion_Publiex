# Verificación local — F3-B.2c (T2) lista y publicación de productos

Fecha: 2026-08-22
Entorno: árbol local de `App_Administracion_Publiex`
Estado: aprobado localmente; smoke autenticado y despliegue pendientes de
aprobación separada.

## Alcance comprobado

- Filtro "Por encargo" server-side mediante `ProductListQuery.web_availability`
  (`made_to_order` / `available`): parseo estricto en el contrato, predicado SQL
  en `ProductRepository.list` y serialización en el cliente API. Los filtros
  Todos / En web / Solo interno / Por encargo se resuelven íntegramente en el
  servidor, sin filtrar en el cliente.
- Switch "Mostrar en web" por fila que publica con `updateProduct`, `If-Match` e
  `Idempotency-Key`; al éxito reemplaza el resumen local con la revisión nueva y
  avisa con toast. Ante `409 REVISION_CONFLICT` recarga la lista y avisa; otros
  errores muestran toast de peligro. El `ProductUpdateError` distingue por
  `code`, no solo por estado HTTP.
- Disponibilidad pública: `null` o `0` → "Por encargo"; `> 0` → "N disponibles".
- Precios con `MoneyText` (`variant="price"`), `0` → "Gratis".
- Lista responsive en tabla con filas que colapsan a tarjetas etiquetadas por
  `data-label` en móvil; sin editor de producto ni alta (fuera de alcance).

## Evidencia de comandos

| Comando | Resultado |
|---|---|
| `pnpm.cmd --filter @publiex/api-contract test` | 17/17 tests OK |
| `pnpm.cmd --filter @publiex/api-worker test` | 65/65 tests OK |
| `pnpm.cmd --filter @publiex/domain test` | 4/4 tests OK |
| `pnpm.cmd --filter @publiex/ui test` | 17/17 tests OK |
| `pnpm.cmd --filter @publiex/admin-ui test` | 115/115 tests OK |
| `pnpm.cmd check` | 218 tests, lint, formato, typecheck, builds, Wrangler dry-run, estructura y escaneo del bundle OK |
| `git diff --check` | OK |

Lint conserva el warning preexistente de Fast Refresh en
`CustomerDetailPage.tsx`; no pertenece a este corte.

## Revisión y correcciones

El agente implementador entregó el módulo y la revisión detectó dos defectos
que el mismo corte corrigió antes de aprobar:

1. Un `});` extra en `product-publish.test.ts` rompía la transformación de
   Vitest; se eliminó.
2. `classifyPublishFailure` trataba cualquier `409` como conflicto de revisión,
   incluido `IDEMPOTENCY_CONFLICT`; se precisó el chequeo a
   `code === "REVISION_CONFLICT"` y se amplió la prueba correspondiente.

La revisión única fue realizada por el orquestador (DeepSeek V4 Pro). No se
crearon subagentes de revisión adicionales.

## Rollback

El corte no tiene commit ni despliegue. Para revertirlo antes de integrar,
retirar el campo `web_availability` del contrato y su parseo, el predicado
`ProductRepository.list`, la serialización en `products-api`, el switch y las
etiquetas de disponibilidad en `ProductsPage`, el módulo `product-publish` y sus
pruebas. No retirar la migración ni el repositorio de F3-B.2a/2b. No se ejecuta
ningún rollback remoto ni destructivo sin aprobación separada.
