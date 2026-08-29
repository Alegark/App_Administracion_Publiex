# MKT-A6 — Resultados de campañas locales

Fecha: 2026-08-28  
Entorno: local, sin proveedor externo ni envío de correo  
Estado: verificado

## Alcance

- Se añadió un contrato allowlisted para resultados agregados de una campaña.
- `EmailOutboxRepository.getCampaignResults` calcula server-side la partición
  de destinatarios (`queued`, `sending`, `sent`, `error`, `not_queued`) y los
  eventos de entrega (`accepted`, `temporary_failure`, `permanent_failure`).
- El Worker expone `GET /api/v1/marketing/campaigns/{id}/results`, protegido
  por Access y con respuesta uniforme para campaña inexistente o método no
  permitido.
- Admin UI consume el endpoint y muestra un modal responsive con carga,
  error/reintento, contadores, actividad más reciente y aclaración de que no
  hay envío externo.

No se creó migración ni se modificaron datos. No se configuraron proveedor,
credenciales, R2, staging, producción ni la web pública.

## Archivos principales

- `packages/api-contract/src/marketing-email-validators.ts`
- `packages/api-contract/src/index.ts`
- `apps/api-worker/src/email-outbox.ts`
- `apps/api-worker/src/index.ts`
- `apps/admin-ui/src/features/marketing/marketing-api.ts`
- `apps/admin-ui/src/features/marketing/MarketingCampaignResultsPanel.tsx`
- `apps/admin-ui/src/features/marketing/MarketingPage.tsx`
- `apps/admin-ui/src/features/marketing/marketing.css`

Las pruebas focales se añadieron junto a los contratos, repositorio, ruta,
cliente y panel.

## Verificación

- `pnpm.cmd --filter @publiex/api-contract exec vitest run src/marketing-email-validators.test.ts --pool=threads`: 5/5.
- `pnpm.cmd --filter @publiex/api-worker exec vitest run src/email-outbox.test.ts src/index.test.ts --pool=threads`: 51/51.
- `pnpm.cmd --filter @publiex/admin-ui exec vitest run src/features/marketing/marketing-api.test.ts src/features/marketing/MarketingPage.test.tsx src/features/marketing/MarketingCampaignResultsPanel.test.tsx --pool=threads`: 16/16.
- `pnpm.cmd typecheck`: correcto.
- `pnpm.cmd lint`: correcto; permanece únicamente el warning previo de
  `react-refresh/only-export-components` en `CustomerDetailPage.tsx`.
- `pnpm.cmd format:check`: correcto.
- `pnpm.cmd test`: 585 pruebas (58 contrato, 10 dominio, 17 UI, 280 Admin UI,
  220 Worker).
- `pnpm.cmd build`: correcto; Vite y Wrangler dry-run completados. Se conserva
  el aviso informativo previo del chunk principal mayor de 500 kB.
- `pnpm.cmd scan:bundle`: correcto, 3 archivos sin marcadores de secretos.
- `git diff --check`: correcto.

## Smoke de navegador

En el servidor local ya disponible en `http://127.0.0.1:5173/`, Marketing
renderizó la lista, audiencia y plantillas sin errores de runtime observables.
El documento no presentó overflow horizontal (`scrollWidth` no superó el
ancho cliente) y el cuerpo mantuvo `overflow: visible`. La sesión local no
estaba autenticada y por eso no había campañas para abrir el modal contra un
Worker con datos; el flujo autenticado y la comprobación en staging siguen
pendientes.

## Rollback y siguientes límites

El corte es reversible eliminando únicamente los cambios MKT-A6 de los archivos
anteriores; no hay migración ni estado remoto que revertir. El siguiente corte
condicionado sigue siendo MKT-A4d: proveedor real, recuperación de `sending`,
credenciales por entorno, rate limiting, staging y smoke autenticado. Las
métricas de apertura, respuesta y compra atribuida requieren una decisión de
instrumentación posterior.
