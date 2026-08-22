# Verificación local — F3-B.2b API y cliente de productos

Fecha: 2026-08-21
Entorno: árbol local de `App_Administracion_Publiex`
Estado: aprobado para continuar con F3-B.2c; no desplegado ni publicado.

## Alcance comprobado

- Contrato de listado paginado con búsqueda, categoría y estados independientes.
- Resumen compacto sin N+1 y detalle completo con variantes y descuentos.
- Rutas privadas de lista, detalle, alta y edición protegidas por Access.
- Alta y edición idempotentes; edición con revisión optimista mediante
  `If-Match`; respuestas de detalle y mutación con `ETag`.
- Validación transaccional de categoría y de ofertas con cantidad mínima única.
- Cliente TypeScript tipado para listar, obtener, crear y actualizar productos.
- Dinero conservado en enteros minor USD; `0` continúa siendo válido.
- No se tocaron UI, CSS, imágenes, R2, staging, web pública ni servicios externos.

## Evidencia de comandos

| Comando | Resultado |
|---|---|
| `pnpm.cmd --filter @publiex/api-contract test` | 17/17 tests OK |
| `pnpm.cmd --filter @publiex/api-worker test` | 64/64 tests OK |
| `pnpm.cmd --filter @publiex/admin-ui test -- products-api.test.ts` | 86/86 tests OK |
| Typecheck de contrato, Worker y Admin UI | OK |
| `pnpm.cmd check` | 188 tests, lint, formato, typecheck, builds, Wrangler dry-run, estructura y escaneo del bundle OK |
| `git diff --check` | OK |

Lint conserva el warning preexistente de Fast Refresh en
`CustomerDetailPage.tsx`; no pertenece a este corte. Las suites y el pipeline se
ejecutaron fuera del sandbox porque Windows bloquea los procesos de
Vitest/esbuild con `spawn EPERM`.

## Revisión y correcciones

El único implementador fue Luna `high` y el único revisor Luna `max`. La revisión
inicial detectó categoría no validada, cantidades mínimas duplicadas y un guard
de listado permisivo. El mismo implementador corrigió los tres puntos, amplió las
pruebas de autenticación, idempotencia y errores, y el mismo revisor aprobó
especificación y calidad sin hallazgos Critical o Important abiertos.

## Rollback

El corte no tiene commit ni despliegue. Para revertirlo antes de integrar,
retirar únicamente las rutas HTTP de productos, el contrato/guard de listado, el
método `ProductRepository.list`, el cliente `products-api` y sus pruebas. No
retirar la migración ni el repositorio de F3-B.2a. No se ejecuta ningún rollback
remoto ni destructivo sin aprobación separada.
