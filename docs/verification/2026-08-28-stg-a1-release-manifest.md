# STG-A1 — Manifiesto de release local

Fecha: 2026-08-29  
Entorno: repositorio local; candidato no publicado  
Estado: candidato no publicable; STG-A1a local verificado y gate blue/green pendiente

## Proveniencia

- Rama: `codex/f3a-clientes-core`.
- `HEAD`: `a5882aa`.
- El árbol tenía 230 entradas modificadas o no versionadas antes de crear la
  evidencia de STG-A1; ahora son 232 incluyendo este manifiesto y la decisión
  de drift. Todavía no existe un commit de release aislado; no se debe hacer
  push del árbol completo sin revisar y aprobar su contenido.
- No se incluyen secretos, tokens, datos reales ni valores de `.dev.vars` en
  este manifiesto.

## Verificación local

`pnpm.cmd check` pasó fuera del sandbox:

- estructura: 21 rutas requeridas;
- lint: 0 errores, con el warning preexistente de Fast Refresh en
  `CustomerDetailPage.tsx`;
- formato y typecheck: aprobados;
- tests: 612 (api-contract 60, domain 10, ui 17, admin-ui 289, api-worker 236);
- build: aprobado; queda el warning informativo de chunk superior a 500 kB;
- Wrangler dry-run: 35 archivos de assets, sin upload;
- escaneo de bundle: 3 archivos, sin marcadores de secretos;
- `git diff --check`: aprobado.

## Configuración de despliegue esperada

- Worker: `publiex-admin`.
- Configuración activa: `apps/api-worker/wrangler.jsonc`.
- Static Assets: `apps/admin-ui/dist` mediante binding `ASSETS`.
- Fallback SPA: `not_found_handling: single-page-application`.
- API ejecutada primero para `/api/*` mediante `run_worker_first`.
- Variables esperadas por entorno: `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`,
  `APP_ORIGIN`, `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN`. Los valores se
  cargan como secretos del entorno y no pertenecen al repositorio.

## Migraciones candidatas 0015–0026

Los siguientes archivos están presentes localmente. La consulta remota de solo
lectura confirmó que la base anterior solo registra `0001`–`0014`; no recibirá
`0015` en adelante. La base v2 limpia recibirá la secuencia completa
`0001`–`0026` después de cerrar STG-A1a.

| Versión | Archivo | SHA-256 |
| --- | --- | --- |
| 0015 | `0015_payments.sql` | `2D09F849B9FC6638D113C7952BD6EF323E50732C34FD02565291A954CE6A76DE` |
| 0016 | `0016_business_events_payment.sql` | `AC090DCB65AA516BCD3494E0BEB44D8BA5BF7C79A92A31CA3D9FE88972E97A62` |
| 0017 | `0017_receipts.sql` | `7293828DDAECED403025ABB88F60F2C5CDE3AE83E685363E48F6D7A777D272CD` |
| 0018 | `0018_customer_commercial_indexes.sql` | `186A1E1F7A48D8C040A353EE129B64DE693F7EEF37AC2D7ABAEC629D3B65D174` |
| 0019 | `0019_settings_company_documents.sql` | `338E9ABF3F5430B4E85E8AF0BA3E90E2E2ACA56DF9F73E5CD77FDC29BF7C8863` |
| 0020 | `0020_reminders_payment_method_settings.sql` | `F4FD08699D913407EE662B6B3C66DD20B6F85AF76A97B3E30D7B27E836B2DDDC` |
| 0021 | `0021_export_settings.sql` | `4C97B41AFB330729B8B20D591F22EBC64B6E5CC418E8D642AA4DE92D783614D4` |
| 0022 | `0022_website_control.sql` | `AA33CAEC496457F66EA64678B651AF884D47ADDBD04ADCDF00D1BDC5EBE9A7CC` |
| 0023 | `0023_marketing_audience_filters.sql` | `4F58EE5657D45636FBCA88037C4A6A3D5F2C072125B1F9A677F094B28D8C4469` |
| 0024 | `0024_email_outbox.sql` | `0E0EA1C73994D9F462E5A4BBD8DAED4E93FD8F157FF51A9D64D9FB131C04FB07` |
| 0025 | `0025_website_banners.sql` | `C77E24149EC62FC781928DAE20E69BE30E1C85D51C561B6AD8852DE44A3A102A` |
| 0026 | `0026_email_templates.sql` | `DD65D247712E5B475CFD1EAFEBA094A6586AF6C3E16DCAA704BB646603CF2ABA` |

### Salvaguarda de drift

El runner local registra `version`, `checksum` y `applied_at`, y ahora compara
los checksums existentes antes de ejecutar una migración faltante. El migrador
de staging ofrece `plan` de solo lectura por defecto, exige el destino v2 y
detiene el proceso ante drift sin aplicación parcial.

### Resultado de la reconciliación de solo lectura

- `publiex-admin-staging` existe en `aws-us-east-1` y conserva lecturas y
  escrituras habilitadas; no se cambió su configuración.
- `0001`–`0010` y `0012`–`0014` coinciden con los checksums locales.
- `0011` diverge: remoto
  `86cdfaacd250617221e0ddd9d4b6d3c63bb9d9a5ec7a05ae3874de3e293c7e20`, local
  `614a85a4dabef7bf694872f3e05c1d6c92c28c61343f0f236073a651677e2e1a`.
- El esquema remoto de `media_objects` y `product_media` no es equivalente al
  SQL local: cambian estados, nulabilidad, `legacy_url`, timestamps, claves e
  índices. El detalle completo está en el preflight y requiere una decisión
  aditiva antes de continuar.
- Los conteos remotos observados fueron `media_objects=1`, `product_media=0` y
  `products=3`; no se leyeron filas de clientes ni contenido de archivos.
- El único objeto remoto está `ready` con `width` y `height` nulos; el candidato
  local exige dimensiones positivas, así que el gate debe resolverlo de forma
  explícita antes de activar cargas o referencias.

### Revalidación remota — 2026-08-29

La consulta de solo lectura no detectó cambios: staging conserva las versiones
`0001`–`0014`, el checksum divergente de `0011` y los conteos
`media_objects=1`, `product_media=0`, `products=3`. No se ejecutaron escrituras,
migraciones, deploys ni operaciones de R2. La consulta de ramas no devolvió
ramas hijas para ensayar la reconciliación. La estrategia blue/green quedó
elegida; el manifiesto espera el endurecimiento local del runner y el gate
operativo para crear v2.

## Gate remoto pendiente

La base actual queda congelada como rollback. La base nueva
`publiex-admin-staging-v2` fue creada y verificada vacía el 2026-08-29. El token
exclusivo se usó localmente; primero el plan devolvió las 26 migraciones
pendientes sin escrituras y luego `--apply` las registró todas. La revalidación
de solo lectura confirmó cero pendientes, checksums coincidentes y ninguna fila
en `PRAGMA foreign_key_check`. Se requiere aprobación operativa explícita para:

La verificación integrada local posterior (`pnpm.cmd check`, 2026-08-29) pasó
estructura, lint (un warning preexistente de Fast Refresh), formato, typecheck,
612 pruebas, build, Wrangler dry-run y escaneo del bundle.

1. creación del commit/push del release candidate aprobado;
2. cambio reversible de secretos y `wrangler deploy` a staging;
3. smoke autenticado del panel y `/catalog` en escritorio y móvil;
4. rollback a la base/Worker anteriores si falla el smoke.

No se crea R2, no se copian imágenes, no se envían correos, no se cambia DNS,
no se toca producción, Supabase ni la web pública vigente.

## Rollback

- Si falla antes del deploy: conservar el árbol local y no publicar.
- Si falla el Worker: volver al último commit/versionado de staging conocido y
  verificar Access.
- Si una migración diverge en v2: abandonar esa base nueva, conservar staging
  sin cambios y no borrar ni editar migraciones históricas.
- Registrar la evidencia y diferenciar siempre local, staging y producción.

## Aprobación

- Preflight local: completado por Luna `max`.
- Gate remoto: base v2 creada y migrada; smoke con datos ficticios, release y
  deploy pendientes de aprobación del dueño.
- Drift 0011: estrategia blue/green elegida; STG-A1a local verificado.
- Release candidate/versión desplegada: pendiente.
