# Verificación local — F3-B.2a Productos

Fecha: 2026-08-21
Entorno: árbol local de `App_Administracion_Publiex`
Estado: aprobado para continuar con F3-B.2b; no desplegado ni publicado.

## Alcance comprobado

- Contratos y guards para `products`, `product_variants` y
  `quantity_discounts`.
- Precio exacto en enteros minor USD; `0` permanece válido y representa
  `Gratis` en la capa de presentación posterior.
- `is_active` e `is_web_visible` independientes; disponibilidad pública
  nullable y no convertida en inventario.
- Migración aditiva `apps/api-worker/turso/migrations/0010_products.sql` con
  FKs, checks, índices y unicidades necesarias.
- Repositorio transaccional con revisión optimista, auditoría, conflictos de
  slug, reemplazo ordenado de variantes/ofertas y mapeo SQLite `0/1`.
- No se tocaron UI, rutas HTTP, R2, secretos, despliegue ni la web pública.

## Evidencia de comandos

| Comando | Resultado |
|---|---|
| `pnpm.cmd --filter @publiex/api-contract typecheck` | OK |
| `pnpm.cmd --filter @publiex/api-contract test` | 16/16 tests OK |
| `pnpm.cmd --filter @publiex/api-worker typecheck` | OK |
| `pnpm.cmd --filter @publiex/api-worker test` | 58/58 tests OK |
| `pnpm.cmd lint` | OK; conserva un warning preexistente de Fast Refresh en `CustomerDetailPage.tsx` |
| `pnpm.cmd format:check` | OK |
| `pnpm.cmd typecheck` | OK |
| `pnpm.cmd verify:structure` | OK; 21 paths |
| `pnpm.cmd build` | OK; Vite y Wrangler `--dry-run` |
| `git diff --check` | OK |

Las suites y el build se ejecutaron una vez fuera del sandbox porque Windows
bloqueaba los workers de Vitest/esbuild con `spawn EPERM`. No se usaron datos
reales ni credenciales.

## Revisión y correcciones

El implementador remoto fue DeepSeek V4 Flash con alcance cerrado. La revisión
puntual del diff detectó y corrigió con el mismo implementador: defaults
opcionales de publicación, bindings booleanos SQLite, fixture de slug, validación
de `sort_order` y actualización solo de colecciones. La revisión Luna solicitada
no devolvió respuesta dentro del límite operativo y fue detenida; el agente
principal realizó la revisión final del contrato, SQL y concurrencia. No se marca
el corte como operativo en staging hasta contar con smoke autenticado y un
despliegue aprobado.

## Rollback

Este corte aún no tiene commit ni despliegue. Para revertirlo antes de integrar,
retirar el diff de los archivos del corte y no ejecutar la migración `0010` en
ningún entorno. Una vez aplicada en una base, la migración requiere un plan de
rollback aprobado; no se ejecuta `DROP` automático.
