# 0010 — Reemplazo blue/green de Turso staging por drift de 0011

Fecha: 2026-08-29  
Estado: estrategia elegida; STG-A1a local verificado y base v2 creada

## Hechos comprobados

- Turso staging actual es `publiex-admin-staging`, usa el motor `libsql` y
  registra las migraciones `0001` a `0014`.
- `0001`–`0010` y `0012`–`0014` coinciden con los checksums locales.
- `0011_product_media.sql` diverge:
  - local: `614a85a4dabef7bf694872f3e05c1d6c92c28c61343f0f236073a651677e2e1a`;
  - remoto: `86cdfaacd250617221e0ddd9d4b6d3c63bb9d9a5ec7a05ae3874de3e293c7e20`.
- El esquema remoto usa estados `ready/deleted/error`, dimensiones anulables,
  `legacy_url` y timestamps obligatorios en `product_media`. El código local
  espera `ready/pending_delete/delete_failed`, dimensiones positivas y otra
  forma de claves e índices.
- Los conteos remotos son `media_objects=1`, `product_media=0` y `products=3`;
  el único objeto tiene dimensiones incompletas. No se inspeccionaron datos de
  clientes ni contenido de archivos.
- No existen ramas hijas de `publiex-admin-staging`.
- El runner local ahora compara checksums antes de aplicar pendientes; el
  comando de staging funciona en modo plan por defecto.

## Decisión seleccionada

Se adopta un reemplazo **blue/green** de staging:

1. `publiex-admin-staging` permanece intacta y operativa como rollback.
2. Se creó el 2026-08-29 una base nueva `publiex-admin-staging-v2` con el
   motor remoto predeterminado `libsql`, separada de producción.
3. La base nueva recibe desde cero la secuencia local `0001`–`0026`; no se
   reescribe ni se finge la aplicación de 0011.
4. Los datos de smoke son ficticios y se crean mediante la API/UI después de
   migrar. La fila incompleta de medios no se copia; permanece preservada en la
   base anterior.
5. El Worker de staging cambia a la base v2 únicamente después de comprobar
   migraciones, pipeline, Access y smoke. La base anterior no se elimina en
   este corte.

Esta decisión evita mantener dos contratos incompatibles en el mismo código y
evita transformar silenciosamente metadatos incompletos. También permite un
rollback por configuración sin destruir el staging anterior.

## Corte local previo — STG-A1a

Luna `max` implementó un corte cerrado antes de crear recursos remotos:

- `apps/api-worker/src/migrate.ts`: consultar `version` y `checksum`, validar
  todas las versiones existentes antes de ejecutar una migración faltante y
  lanzar un error explícito de drift sin exponer SQL ni secretos.
- `apps/api-worker/src/turso.test.ts`: cubrir checksum coincidente, checksum
  divergente y ausencia de aplicación parcial después del rechazo.
- `apps/api-worker/scripts/migrate-staging.ts`: comando reproducible con modo
  plan por defecto y escritura solo con `--apply`; carga migraciones ordenadas,
  valida versiones duplicadas y nunca imprime credenciales.
- `apps/api-worker/package.json`: exponer un único script de migración que
  preserve el modo plan como comportamiento predeterminado.

El corte local no creó bases, tokens, ramas, secretos, commits, pushes ni
deploys. Pasó las pruebas focales (8/8), `pnpm check` (609 pruebas) y
`git diff --check`.

## Gate remoto posterior

Tras aprobar el diff local de STG-A1a y crear v2:

1. generar una credencial exclusiva para la base nueva y guardarla únicamente
   como secreto de staging;
2. ejecutar primero el plan de migración y luego `--apply` sobre v2;
3. verificar `schema_migrations`, checksums, tablas, índices y FKs;
4. crear datos ficticios de smoke mediante UI/API;
5. cambiar los secretos del Worker de staging, desplegar el release aprobado y
   recorrer panel y `/catalog` en escritorio y móvil;
6. documentar versión del Worker, commit, conteos y resultados sin secretos.

Crear la base, generar credenciales, cambiar secretos, hacer commit/push o
desplegar requieren autorizaciones operativas separadas aun cuando esta
estrategia ya esté elegida.

## Rollback

- Antes del cambio del Worker: abandonar v2 sin afectar el staging vigente.
- Después del cambio: restaurar `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN` del
  staging anterior y volver a la última versión conocida del Worker.
- No borrar ninguna base hasta cerrar el período de observación y obtener una
  aprobación destructiva separada.

## Fuera de alcance

Esta decisión no crea R2, no copia Supabase Storage, no activa correo, no toca
producción, no cambia DNS y no modifica la web pública vigente.
