# SET-A2 — Datos de empresa y documentos

Fecha: 2026-08-27  
Entorno: local, rama de integración  
Alcance: contrato, migración, repositorios, API privada, cliente TypeScript y
UI responsive de Empresa y Documentos.

## Entregado

- Se añadió el contrato estricto de `company_profile` y `document_settings`.
  El perfil cubre nombre legal/comercial, RIF o documento, teléfono, correo,
  dirección, ciudad, datos bancarios/de pago y la referencia futura del logo.
- Se añadió la migración aditiva `0019_settings_company_documents.sql`.
  Crea los dos singletons, conserva `company.name` como compatibilidad con
  SET-A1, amplía las revisiones de `document_sequences` y deja IVA en enteros
  basis points. El logo binario no se guarda en Turso.
- `CompanyProfileRepository` y `DocumentSettingsRepository` validan en el
  servidor, usan transacciones, revisión optimista y auditoría. Las secuencias
  de cotizaciones, pedidos y recibos no pueden retroceder, cambiar formato si
  ya existen documentos ni colisionar con números usados.
- Se añadieron `GET`/`PUT` privados para `/api/v1/control/company` y
  `/api/v1/control/documents`, con Access, método HTTP, validación, conflictos
  `409`, ausencia `404` y disponibilidad `503` uniformes.
- La UI carga y guarda Empresa, Documentos y el backup legado en una sola vista.
  Incluye IVA on/off y tasa con dos decimales, forma de pago, textos
  predeterminados y las tres secuencias. Los campos se apilan en móvil y no se
  reintroducen LAN, sincronización local ni moneda principal.

## Fuera de alcance

- No se suben logos ni otros binarios a R2 en este corte.
- No se modifican Turso remoto, staging, producción, Supabase, la web pública,
  secretos ni infraestructura.
- Recordatorios, métodos de pago configurables, sesiones, backups/exportes y
  analítica conservan sus cortes propios.

## Verificación automatizada

Comandos ejecutados el 2026-08-27:

```text
pnpm.cmd test --pool=threads --maxWorkers=1
  api-contract: 5 archivos / 35 pruebas
  domain:       1 archivo  / 10 pruebas
  ui:           1 archivo  / 17 pruebas
  admin-ui:    41 archivos / 225 pruebas
  api-worker:  19 archivos / 163 pruebas
  Total: 450 pruebas aprobadas

pnpm.cmd --filter @publiex/api-worker test --pool=threads --maxWorkers=1 settings-a2.test.ts
  1 archivo / 5 pruebas aprobadas

pnpm.cmd typecheck
  5 paquetes correctos

pnpm.cmd lint
  0 errores; permanece el warning histórico de Fast Refresh en
  apps/admin-ui/src/features/customers/CustomerDetailPage.tsx:70

pnpm.cmd format:check
  All matched files use Prettier code style!

pnpm.cmd verify:structure
  Scaffold verified: 21 required paths present.

pnpm.cmd scan:bundle
  Browser bundle verified: 3 files without secret markers.

pnpm.cmd build
  Vite: 1780 módulos transformados.
  Wrangler dry-run: 35 archivos de assets, 385.65 KiB / 61.54 KiB gzip.
```

Las pruebas del Worker usan SQLite en memoria y un contexto Access sintético;
no prueban una base Turso remota.

## Verificación de navegador local

- Se inició el shell local y se inspeccionó el DOM en 1280 px y 390×844 px.
- El shell no presentó overlays ni errores de consola y el documento móvil no
  tuvo overflow horizontal (`body/document width = viewport width`).
- La sesión del navegador no estaba autenticada ante Access; por eso la vista
  mostró el estado accionable de sesión no autorizada y no se afirma un smoke
  autenticado extremo a extremo.

## Resultado y rollback

SET-A2 queda cerrado únicamente en local. Para revertirlo sin tocar datos
externos, se deja de consumir `/api/v1/control/company` y
`/api/v1/control/documents`, se retira la migración antes de aplicarla en otro
entorno y se conserva SET-A1 como compatibilidad. No se ejecutó commit, push ni
deploy.
