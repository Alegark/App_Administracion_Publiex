# ADR-0022 — Numeración configurable y renumeración segura de cotizaciones

- Estado: aceptada para implementación y gate de staging
- Fecha: 2026-09-14
- Relacionado con: `docs/decisions/0001-operational-data-contracts.md`,
  `docs/decisions/0013-git-delivery-workflow.md`,
  `docs/decisions/0021-public-quote-checkout-service-binding.md` y NUM-A1

## Contexto

Las cotizaciones necesitan continuar una numeración externa configurable sin
perder su UUID interno ni sus relaciones. También deben poder corregirse
después de emitidas cuando el número del documento externo no coincide. Una
actualización directa de `quotes.document_number` permitiría reutilizar números,
rompería el replay público COT-A3 y dejaría una secuencia que podría retroceder.

## Decisión

La migración `0040_quote_number_history.sql` crea
`quote_number_history`, con `document_number` único y registros append-only de
backfill, emisión y renumeración. La tabla no tiene una FK hacia `quotes` para
que los números permanezcan reservados aunque una cotización sea eliminada.
El backfill conserva el número, actor y fecha de cada cotización existente.

La respuesta de Configuración expone `has_issued_documents`, derivado de los
números actuales e históricos. Antes de emitir el primer documento se pueden
cambiar prefijo, relleno y próximo número. Después de emitir, prefijo y relleno
quedan bloqueados; `next_value` solo avanza y debe quedar por encima de todos
los números usados con el prefijo vigente. El campo se presenta como
“Próximo número a emitir”; si el último número externo fue 150 se ingresa 151.

El administrativo ofrece `POST /api/v1/quotes/:id/renumber`. La operación
exige la autorización privada existente, `If-Match`, `Idempotency-Key`, un
entero positivo `new_number` y una razón obligatoria. Dentro de una sola
transacción reclama el número formateado con el prefijo y relleno configurados,
inserta su historial, actualiza la cotización y su revisión, avanza la
secuencia cuando corresponde, actualiza el resultado público guardado por
COT-A3 y registra evento/auditoría con número anterior, nuevo, razón, actor,
fecha y request id. Un conflicto único o de revisión revierte toda la
operación. Los estados abierta, cerrada y convertida son válidos; en una
convertida se advierte que el número de pedido no cambia.

Los UUID, líneas, snapshots, relaciones y números de orden permanecen
intactos. PDFs y mensajes ya emitidos conservan el número anterior; los
documentos futuros usan el actual y la interfaz lo advierte. El endpoint no
renumera pedidos ni recibos.

## Alternativas descartadas

- Editar `quotes.document_number` sin historial: permitiría reutilización y
  no actualizaría los replays públicos.
- Reservar números en memoria o en Cloudflare: no resuelve concurrencia ni
  mantiene una autoridad transaccional compartida.
- Reutilizar la secuencia de emisión como historial: no conserva números
  retirados después de una renumeración o eliminación.
- Ampliar la acción a pedidos o recibos: cambia el alcance y sus relaciones
  financieras sin una decisión propia.

## Verificación, activación y rollback

La verificación cubre contrato estricto, permisos de la ruta privada,
backfill, formato, bloqueo de configuración, transacciones, concurrencia,
If-Match, idempotencia, conflictos únicos, auditoría, estados convertidos,
replay COT-A3 y preservación después de eliminar una cotización. La UI se
revisa en escritorio y en 393×852. Staging aplica la migración y despliega el
administrativo por SHA exacto; el Worker público no cambia porque el contrato
de captura ya recibe el número actualizado desde el resultado guardado.

El rollback apaga la acción desde el acceso administrativo o redeploya el SHA
anterior compatible. No se borran `quote_number_history`, cotizaciones,
auditorías ni guardas; el código compatible puede seguir leyendo los números
actuales mientras se investiga un fallo.
