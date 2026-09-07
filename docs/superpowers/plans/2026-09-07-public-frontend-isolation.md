# Public Frontend Isolation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aislar el frontend público visualmente aprobado y su build de Cloudflare del monorepo legacy, manteniendo la UI en `Alegark/CatalogoPubliex` y dejando el administrativo en `App_Administracion_Publiex` sin compartir shell, sesión ni bundle.

**Architecture:** El Worker público seguirá sirviendo únicamente los assets de `artifacts/catalogo` y las lecturas allowlisted `GET /api/v1/catalog/*`. Se retirarán del grafo de compilación público las dependencias y referencias que solo pertenecen al backend/admin legacy, pero se conservarán esas fuentes en disco como rollback hasta los gates de cutover. El panel admin conservará sus módulos privados y `/catalog` seguirá siendo transitorio hasta que el Worker público pase su smoke completo.

**Tech Stack:** React, Vite, TypeScript, TanStack Query, Wouter, Tailwind, Radix UI, Lucide, Cloudflare Workers Static Assets, Worker/API TypeScript y Turso server-side.

**Spec:** `AGENTS.md`, `ROADMAP.md` (DEP-A1/DEP-A3 y extracción de `/catalog`), `SPECS.md` secciones 3.1, 26 y PUB-A1/PUB-A4, `docs/decisions/0011-separated-public-admin-deployments.md`.

## Global Constraints

- La web pública y el administrativo son dos aplicaciones, Workers, orígenes y pipelines separados; no compartir el bundle ni la sesión.
- El navegador no accede a Turso ni recibe credenciales R2; el Worker es el único dueño de esas conexiones.
- El Worker público solo expone `GET /api/v1/catalog/categories`, `products`, `products/:slug`, `exchange-rate` y `banners` en esta fase.
- No importar el shell público al bundle final de `apps/admin-ui`; `/catalog` es transitorio y se retira solo después del cutover aprobado.
- Mantener las fuentes legacy, Vercel/Supabase y la versión Worker desplegada como rollback; no borrar `api-server`, `lib/*`, `/admin` ni documentación histórica en este corte.
- No cambiar Turso, R2, DNS, Access, secretos o producción como parte del aislamiento local.
- Mantener la regla de dominio `product_variants`, precios cero como `Gratis` y los contratos públicos allowlisted ya congelados.

---

### Task 1: Crear una rama corta de aislamiento sobre el Worker público verificado

**Files:**
- Modify: ninguno antes de validar la base.
- Test: estado Git de `C:\Programacion\Proyectos\CatalogoPubliex`.

**Interfaces:**
- Consumes: `origin/codex/dep-a3-public-worker` en `4992e07`.
- Produces: rama local `codex/public-frontend-isolation` con el Worker y el adaptador DEP-A1/DEP-A3 intactos.

- [x] **Step 1: Confirmar el árbol de trabajo y la base.**

```powershell
git -C C:\Programacion\Proyectos\CatalogoPubliex status --short --branch
git -C C:\Programacion\Proyectos\CatalogoPubliex rev-parse HEAD
```

Expected: árbol limpio en `codex/dep-a3-public-worker-staging`, HEAD `4992e07` o el SHA equivalente aprobado; ningún artefacto generado entra al diff.

- [x] **Step 2: Crear la rama de corte sin tocar el remoto.**

```powershell
git -C C:\Programacion\Proyectos\CatalogoPubliex switch -c codex/public-frontend-isolation
```

Expected: la rama apunta al Worker público verificado; no se hace push ni deploy durante este paso.

### Task 2: Quitar del grafo público las dependencias exclusivamente legacy

**Files:**
- Modify: `C:\Programacion\Proyectos\CatalogoPubliex\artifacts\catalogo\package.json`
- Modify: `C:\Programacion\Proyectos\CatalogoPubliex\artifacts\catalogo\tsconfig.json`
- Modify: `C:\Programacion\Proyectos\CatalogoPubliex\artifacts\catalogo\vite.config.ts`
- Modify: `C:\Programacion\Proyectos\CatalogoPubliex\package.json`
- Modify: `C:\Programacion\Proyectos\CatalogoPubliex\pnpm-lock.yaml`
- Test: `C:\Programacion\Proyectos\CatalogoPubliex\artifacts\catalogo\src\App.tsx` y sus imports transitivos.

**Interfaces:**
- Consumes: `App.tsx`, `main.tsx`, `Home`, `ProductDetail`, los componentes públicos listados en el inventario de Astra y `worker/src/index.ts`.
- Produces: un paquete público que no declara ni referencia `@workspace/api-client-react`, `jspdf` o los tres plugins Replit; el backend/admin legacy queda fuera del grafo, no eliminado.

- [x] **Step 1: Escribir el verificador de frontera antes de limpiar.** Crear `scripts/verify-public-boundary.mjs` que falle si el paquete público declara `@workspace/api-client-react`, `jspdf` o `@replit/*`, si `tsconfig.json` conserva la referencia `../../lib/api-client-react`, o si el grafo de entrada `App.tsx` importa `pages/Admin`, `components/AnalyticsAdmin`, `components/finance`, `lib/admin-*` o `@workspace/*`.

- [x] **Step 2: Ejecutar el verificador contra el estado actual.**

```powershell
node scripts/verify-public-boundary.mjs
```

Expected: FAIL enumerando las referencias legacy que la limpieza debe retirar; no modificar fuentes admin para hacer pasar el verificador.

- [x] **Step 3: Retirar solo declaraciones y plugins no usados por el frontend público.** Quitar de `artifacts/catalogo/package.json` `@workspace/api-client-react`, `jspdf`, `@replit/vite-plugin-cartographer`, `@replit/vite-plugin-dev-banner` y `@replit/vite-plugin-runtime-error-modal`; quitar la referencia de proyecto a `../../lib/api-client-react` en `tsconfig.json`; retirar de `vite.config.ts` el overlay y la carga condicional Replit, conservando React, Tailwind, los alias de assets y el build `dist/public`; quitar del `package.json` raíz `@replit/connectors-sdk` solo si el verificador confirma que ningún workspace lo importa.

- [x] **Step 4: Regenerar el lockfile sin actualizar versiones.**

```powershell
pnpm.cmd install --lockfile-only --frozen-lockfile=false
```

Expected: desaparecen únicamente los paquetes transitivos que ya no tienen consumidor público; no se cambian versiones no relacionadas ni se retiran los workspaces legacy.

- [x] **Step 5: Ejecutar el verificador limpio.**

```powershell
node scripts/verify-public-boundary.mjs
```

Expected: PASS; `api-server`, `lib/db`, `lib/api-spec`, `lib/api-zod`, `/admin`, `FinanceAdmin`, `admin-uploads` y `ProductKeywordPicker` siguen en disco pero no son dependencias del entrypoint público.

### Task 3: Probar el build aislado y conservar el contrato público

**Files:**
- Modify: `C:\Programacion\Proyectos\CatalogoPubliex\scripts\verify-public-boundary.mjs` solo si una comprobación descubierta en Task 2 necesita precisión.
- Test: `C:\Programacion\Proyectos\CatalogoPubliex\artifacts\catalogo\src\lib\public-catalog-api.test.ts`, `worker/src/index.test.ts`.

**Interfaces:**
- Consumes: las cinco lecturas públicas allowlisted y el modelo visual que transforma `product_variants` a opciones de presentación.
- Produces: build reproducible del frontend público y dry-run del Worker sin módulos backend/admin en el artefacto.

- [x] **Step 1: Instalar solo los filtros necesarios para este corte.**

```powershell
pnpm.cmd install --filter @workspace/catalogo --filter @publiex/public-worker --frozen-lockfile
```

Expected: la instalación dirigida no ejecuta Express, Drizzle, PostgreSQL ni los scripts de administración legacy.

- [x] **Step 2: Ejecutar typecheck y tests del catálogo.**

```powershell
pnpm.cmd --filter @workspace/catalogo typecheck
pnpm.cmd --filter @workspace/catalogo test
```

Expected: pasan las pruebas de normalización de respuestas, páginas, centavos, variantes, `Gratis`, errores y fallback sin depender de Turso remoto.

- [x] **Step 3: Ejecutar typecheck, tests y build del Worker público.**

```powershell
pnpm.cmd --filter @publiex/public-worker typecheck
pnpm.cmd --filter @publiex/public-worker test
pnpm.cmd --filter @publiex/public-worker build
```

Expected: el dry-run de Wrangler lee solo `artifacts/catalogo/dist/public`, conserva CSP y bindings `ASSETS`, `APP_ORIGIN`, `PUBLIC_MEDIA_MODE` y no lista módulos privados.

- [x] **Step 4: Añadir al verificador una inspección del artefacto.** Comprobar que `dist/public` contiene `index.html`, el bundle React, favicon/medios públicos esperados y ninguna cadena de `TURSO_AUTH_TOKEN`, `TURSO_DATABASE_URL`, `api-server`, `drizzle`, `pg`, `jspdf` o rutas `/admin`.

- [ ] **Step 5: Verificar navegación y responsive sin mutaciones.** Abrir el preview o el Worker staging y comprobar `/`, `/producto/<slug>`, búsqueda/categorías, selector de variante, `Gratis`, cambio USD/Bs, carrito/WhatsApp, estado vacío/error y 390×844/1440×900. Con Turso sin secreto, documentar explícitamente `503` seguro como estado esperado; no convertirlo en éxito de catálogo.

### Task 4: Registrar evidencia y preparar la entrega sin retirar legacy

**Files:**
- Create: `C:\Programacion\Proyectos\App_Administracion_Publiex\docs\verification\2026-09-07-public-frontend-isolation.md`
- Modify: `C:\Programacion\Proyectos\App_Administracion_Publiex\ROADMAP.md` solo para reflejar la evidencia si todos los gates de Task 3 pasan; no marcar DEP-A3 completo mientras falte el smoke Turso/R2.

**Interfaces:**
- Consumes: SHA del corte público, resultados de tests/build/dry-run y smoke responsive.
- Produces: evidencia fechada que distingue aislamiento local de despliegue y deja explícitos los pendientes Turso, R2, DNS y cutover.

- [x] **Step 1: Registrar qué se conservó y qué quedó fuera.** Incluir el inventario público reutilizado (`App`, páginas, Layout/Header, tarjetas, detalle, carrito, moneda, banners, métodos de pago, estados y utilidades) y el inventario legacy excluido; no copiar `SPEC.md`, `PROJECT_CONTEXT.md`, `CONVERSATION_CONTEXT.md` ni `replit.md` al admin.

- [x] **Step 2: Ejecutar el pipeline final del corte.**

```powershell
node scripts/verify-public-boundary.mjs
pnpm.cmd --filter @workspace/catalogo typecheck
pnpm.cmd --filter @workspace/catalogo test
pnpm.cmd --filter @publiex/public-worker typecheck
pnpm.cmd --filter @publiex/public-worker test
pnpm.cmd --filter @publiex/public-worker build
git -C C:\Programacion\Proyectos\CatalogoPubliex diff --check
```

- [x] **Step 3: Revisar diff y cerrar Git solo después de aprobación del resultado.** Commit convencional, push de la rama corta y PR del corte público; no integrar en `main`, no borrar legacy, no cambiar secretos ni desplegar producción.

## Fuera de alcance de este plan

- Borrar físicamente el monorepo legacy o sus documentos históricos.
- Retirar `/catalog` del administrativo antes del cutover público aprobado.
- Copiar el shell público al bundle administrativo final.
- Crear/cambiar secretos Turso, migrar datos, copiar R2, configurar DNS o Cloudflare Access.
- Cambiar `lib/assets.ts` para inventar o retirar imágenes fallback; eso requiere un corte visual/asset separado porque puede alterar la presentación.
- Habilitar POST de analítica comercial desde la web pública; el Worker de esta fase conserva solo los cinco GET allowlisted.

## Riesgos y rollback

- Quitar un plugin puede romper desarrollo local si se usa una ruta no incluida en el entrypoint; el typecheck/build dirigido y el verificador deben detectarlo.
- Reducir el workspace completo en lugar del grafo público puede romper el rollback legacy; por eso este corte solo desconecta dependencias y conserva fuentes/workspaces.
- El fallback de imágenes histórico puede ocultar que R2 aún no está integrado; el smoke debe reportar `image_url: null`/placeholder y no marcar R2 como hecho.
- Rollback: revertir el commit de aislamiento y volver a desplegar la versión pública anterior `3a653e40-9581-4503-bc69-3b0dbb992b75`; la web vigente, el Worker admin y Supabase permanecen intactos.
