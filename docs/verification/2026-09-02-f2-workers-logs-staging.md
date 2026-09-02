# F2 — Workers Logs nativos en staging

Fecha de ejecución: 2026-09-01 (hora local, `2026-09-02T01:37Z` en Cloudflare)

Commit de configuración: `ded7a36`

Worker: `publiex-admin`

Entorno: staging

## Alcance

Se habilitó la observabilidad nativa de Cloudflare únicamente en
`apps/api-worker/wrangler.jsonc`:

```jsonc
"observability": {
  "enabled": true,
  "head_sampling_rate": 1,
},
```

El corte no añade alertas, Logpush, OpenTelemetry ni destinos externos. No se
modificaron producción, Supabase, Turso, R2, migraciones, bindings ni el
contrato HTTP. Los eventos de aplicación siguen limitados a datos técnicos
allowlisted, sin PII, cuerpos, credenciales o secretos. La decisión queda en
`docs/decisions/0015-workers-logs-staging.md`.

## Evidencia

- `pnpm check` terminó con código 0 después del cambio. Pasaron formato,
  typecheck, build, escaneo del bundle y las suites del repositorio (64
  api-contract, 10 domain, 19 ui, 323 admin-ui, 270 api-worker y 1 manifest).
- El dry-run de Wrangler terminó correctamente con 35 assets (`665.24 KiB`,
  `102.80 KiB` gzip) y sin migraciones.
- El deploy aprobado por Wrangler terminó correctamente el
  `2026-09-02T01:37:07Z`, con versión
  `1b7b1b0c-3797-4f82-b24a-039d7d33e9e2` al 100 % del tráfico. El despliegue
  conserva el trigger `*/5 * * * *` y los bindings de staging existentes.
- El tail filtrado por esa versión se mantuvo abierto durante una ventana
  acotada de 20 segundos y no recibió un evento durante ese intervalo. No se
  abrió un tail global para evitar capturar logs ajenos al alcance de esta
  validación. La consulta visual en el panel de Cloudflare queda como
  comprobación manual posterior si se necesita observar una invocación concreta.

## Retención, rollback y límites

La retención efectiva de Workers Logs depende del plan de Cloudflare; este
corte no promete una retención superior a la nativa ni configura exportación o
alertas. Para revertirlo, retirar el bloque `observability` y desplegar de nuevo
la versión aprobada anterior (`be2c24d9-be05-43f0-8066-bc8fe9a05691`).
