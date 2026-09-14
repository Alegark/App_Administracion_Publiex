# NUM-A1 — numeración configurable y renumeración segura local

- Fecha: 2026-09-14 (America/Caracas).
- Estado: implementación, pruebas y pipeline local aprobados; el código quedó
  integrado en `main` mediante el PR #71. El gate de staging está registrado en
  `docs/verification/2026-09-14-num-a1-quote-numbering-staging.md`; queda
  pendiente únicamente una captura móvil independiente porque el navegador
  Edge disponible no aplica el override de viewport 393×852.
- Implementación: rama `codex/num-a1-quote-renumber` (`668d0fd`), basada en
  `main` `116c0c6`; merge sin squash `0e1007b`.

## Alcance verificado

La Configuración muestra `Próximo número a emitir`, permite indicar el número
siguiente cuando todavía no hay documentos y bloquea prefijo/relleno después de
la primera emisión. El administrativo ofrece `Cambiar número` para cotizaciones
abiertas, cerradas y convertidas. La confirmación exige número entero, razón e
incluye advertencias sobre PDFs/mensajes anteriores y sobre el número de pedido
intacto cuando la cotización ya fue convertida.

La migración `0040_quote_number_history.sql` crea un historial único y
append-only, hace backfill de cotizaciones existentes y no agrega una FK para
conservar reservas después de eliminar una cotización. El endpoint privado
actualiza cotización, secuencia, replay COT-A3, evento y auditoría dentro de una
transacción con `If-Match` e idempotencia. Los conflictos de número y revisión
revierten el cambio completo.

## Evidencia local

- Pruebas focales de contrato, API Worker, repositorio y UI: **162 tests pasan**
  en 10 archivos; la repetición UI posterior al ajuste de desmontaje pasó 22
  tests en 4 archivos sin warnings propios.
- El repositorio prueba backfill/emisión, renumeración ascendente y descendente,
  secuencia que no retrocede, replay actualizado, historial/auditoría, estados
  convertidos, preservación del número de pedido, idempotencia, revisión,
  conflictos únicos y no reutilización tras eliminar una cotización.
- `pnpm check` completo: estructura (21 rutas), lint, formato, cinco
  typechecks, **858 tests** del workspace, inventario (8), builds, Wrangler
  dry-run y escaneo de bundle pasan. El runner de `admin-ui` imprime el
  diagnóstico de conexión rechazada de un fixture existente hacia
  `localhost:3000`, pero finaliza correctamente con 78 archivos y 390 tests
  aprobados.
- La revisión responsive local automatizada cubre la nueva modal, acciones y
  configuración; el navegador bloqueó abrir `127.0.0.1` por su política de URL.
  La revisión visual de escritorio staging quedó aprobada; la limitación de
  viewport móvil del navegador disponible está descrita en la evidencia
  staging.

## Activación y rollback

Staging aplicó `0040` después del último esquema integrado, verificó el
checksum de las migraciones `0001`–`0040` y desplegó el administrativo por el
SHA integrado. El Worker público no requiere un artefacto nuevo: consume la
referencia actualizada que conserva el guard COT-A3.

El rollback es detener la acción administrativa o redeployar el SHA anterior
compatible; no se borran historial, cotizaciones, auditorías ni guardas. No se
modificaron Vercel, producción, DNS, Supabase ni datos de producción. El token
temporal usado para la migración no se guardó en archivos ni Git.
