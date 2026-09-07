# Aislamiento del frontend público — 2026-09-07

## Alcance

Se ejecutó el primer corte de saneamiento del repositorio público en la rama
`codex/public-frontend-isolation`, basada en `codex/dep-a3-public-worker` y el
adaptador DEP-A1. El corte conserva la interfaz pública de
`artifacts/catalogo/src` y desconecta del grafo de compilación las piezas que
solo pertenecen al monorepo legacy:

- `@workspace/api-client-react` y la referencia de proyecto de
  `lib/api-client-react`;
- `jspdf`, usado únicamente por `FinanceAdmin`/`BudgetPdf` excluidos del entrypoint;
- plugins y conector de Replit;
- imports administrativos alcanzables desde `App.tsx`.

No se borraron `artifacts/api-server`, `lib/*`, `/admin`, `FinanceAdmin`,
`admin-uploads`, documentación histórica ni assets de rollback. El shell público
no se copió al bundle final de `apps/admin-ui`; `/catalog` continúa siendo
transitorio según ADR-0011.

## Verificación

Ejecutado desde `C:\Programacion\Proyectos\CatalogoPubliex`:

```text
node scripts/verify-public-boundary.mjs                 PASS (30 módulos)
pnpm --filter @workspace/catalogo typecheck             PASS
pnpm --filter @workspace/catalogo test                  PASS (17 tests)
pnpm --filter @publiex/public-worker typecheck          PASS
pnpm --filter @publiex/public-worker test               PASS (4 tests)
pnpm --filter @publiex/public-worker build               PASS (Wrangler dry-run)
prettier --check archivos del corte                    PASS
git diff --check                                        PASS
```

El dry-run conserva `ASSETS`, `APP_ORIGIN`, `PUBLIC_MEDIA_MODE`, CSP y el
directorio `artifacts/catalogo/dist/public`. No se cargaron secretos ni se
realizó un deploy después de este corte; el Worker staging conserva la versión
remota anterior. El build mantiene las advertencias no bloqueantes conocidas:
la sourcemap de `tooltip.tsx` y el chunk principal mayor de 500 kB.

## Límites y pendientes

- El Worker público continúa limitado a los cinco `GET` allowlisted de DEP-A3.
- Sin `TURSO_AUTH_TOKEN`, las rutas de catálogo responden `503` seguro; eso no
  se cuenta como smoke de catálogo operativo.
- R2, imágenes reales, responsive remoto con datos, DNS, producción y cutover
  permanecen pendientes.
- No se marca DEP-A3 completo ni se retira `/catalog` del administrativo.

## Rollback

Revertir el commit de aislamiento devuelve el grafo anterior sin afectar el
Worker administrativo, la web vigente, Supabase ni la versión pública
desplegada `3a653e40-9581-4503-bc69-3b0dbb992b75`.
