# Verificación local F8-A1 — origen de mutaciones y cabeceras HTTP

**Fecha:** 2026-08-28  
**Entorno:** árbol local de integración  
**Alcance:** hardening del límite HTTP del Worker, sin datos remotos ni despliegue.

## Cambios comprobados

- Las respuestas JSON del Worker incluyen `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer` y una política CSP mínima para respuestas de
  API (`default-src 'none'`, sin `frame-ancestors` ni `base-uri` externos).
- Las mutaciones bajo `/api/` (`POST`, `PUT`, `PATCH` y `DELETE`) aceptan
  llamadas servidor a servidor sin `Origin`, pero rechazan un origen de
  navegador distinto del mismo origen de la solicitud o de `APP_ORIGIN`.
- El origen configurado admite una barra final y se rechazan valores
  malformados, `null`, credenciales embebidas y configuraciones inválidas.
- El rechazo ocurre antes de Access y devuelve el contrato uniforme
  `403 FORBIDDEN` con `request_id`.
- Las lecturas públicas `GET` no quedan bloqueadas por este guard.

## Verificación ejecutada

1. `pnpm.cmd --filter @publiex/api-worker test src/request-security.test.ts src/index.test.ts --pool=threads`
   — 2 archivos, 53 pruebas aprobadas.
2. `pnpm.cmd check` — estructura (21 rutas), lint, formato, typecheck, 600
   pruebas, build Vite/Wrangler dry-run y escaneo del bundle aprobados.

El lint conserva únicamente el warning preexistente de Fast Refresh en
`CustomerDetailPage.tsx`; el build conserva el aviso informativo de chunk
grande de Vite. Ninguno bloquea el pipeline.

## Límites y rollback

Este corte no crea recursos Cloudflare, modifica Access, Turso, R2, DNS,
secretos, staging, producción ni la web pública. `APP_ORIGIN` queda como
variable opcional del Worker; si no se define, se usa el origen de la propia
solicitud. El rollback local consiste en retirar el guard de
`request-security.ts`, su importación y las cabeceras añadidas, sin tocar datos.

## Pendientes que no se cierran aquí

Rate limiting operativo, retención/alertas de Workers Logs, smoke autenticado
en staging, carga binaria y URLs R2, proveedor de correo, migración/cutover y
revisión final responsive siguen sujetos a sus gates del `ROADMAP.md`.
