# MKT-A1d — Marketing verificado en staging

Fecha: 2026-08-22.

## Alcance comprobado

- Migración `0012_marketing_campaigns` aplicada en `publiex-admin-staging` con
  checksum `97c8683e8dccfe9c2afeeadfba85b19f69c8f2826859bbe2e28714f931d0238c`.
- Tablas `marketing_campaigns` y `campaign_recipients` e índices relacionados
  presentes en Turso.
- Worker desplegado inicialmente como `42eb7f9d-b436-4770-9704-492ab2e634c0`.
- El primer smoke descubrió que el adaptador transaccional interpretaba filas
  posicionales como objetos. Los INSERT se confirmaban, pero la respuesta e
  idempotencia contenían campos `undefined`.
- Se corrigió la normalización usando los nombres de `columns`, conservando
  filas que ya llegan como objetos y sin cambiar los SELECT no transaccionales.
- Corrección desplegada como `1508d255-ee5b-4c72-8386-28951630da54`.

## Smoke autenticado

Con sesión Access activa se verificó mediante la interfaz:

- listado de borradores persistidos;
- alta de un borrador ficticio sin envío;
- edición y recarga;
- creación de un cliente ficticio con correo `example.test`;
- selección manual, snapshot y conteo de un destinatario;
- conflicto de revisión con dos editores: el intento obsoleto recibió `409`,
  conservó su formulario y no sobrescribió la revisión vigente;
- consulta de control final: campaña en selección `manual`, revisión `4`, un
  destinatario y asunto vigente `Revisión vigente de Marketing`.

Los dos borradores creados antes de la corrección y el destinatario ficticio se
conservan etiquetados `[SMOKE]`; no existe todavía un comando autorizado de
descarte/archivo para retirarlos sin manipular la base directamente.

No se configuró proveedor, no se enviaron correos y no se tocó producción, la
web pública, Supabase ni R2.

## Verificación automatizada y revisión

- `pnpm.cmd check`: aprobado.
- 277 tests: contrato 20, dominio 4, UI 17, Admin UI 146 y Worker 90.
- Lint sin errores; permanece el warning previo de Fast Refresh en
  `CustomerDetailPage.tsx`.
- Builds, Wrangler dry-run, verificación de estructura y escaneo del bundle:
  aprobados.
- Revisión Luna Max: aprobada sin hallazgos Critical/High/Medium.

## Rollback

- Worker: volver a `f61ed8f8-1ed5-4ac9-abe8-222bda6abd47`.
- Datos: conservar `0012`; eliminar tablas sería destructivo y requiere una
  aprobación separada. La funcionalidad puede quedar inactiva restaurando el
  Worker anterior.
