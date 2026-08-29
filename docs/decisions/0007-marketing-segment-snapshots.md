# ADR-0007 — Segmentos de Marketing y snapshots de destinatarios

**Estado:** aceptada para el corte local MKT-A3  
**Fecha:** 2026-08-28

## Contexto

MKT-A2 calcula una audiencia server-side para que el administrador la revise,
pero la consulta era efímera. Una campaña necesita conservar qué filtro se
eligió y qué destinatarios estaban habilitados en el momento de guardar el
borrador, sin exponer Turso al navegador ni depender de que los datos del
cliente permanezcan iguales.

## Decisión

Se amplía la selección de campañas a `all`, `segment` y `manual`. Para
`segment`, `marketing_campaigns.audience_filter_json` guarda únicamente el
filtro normalizado (segmento, inactividad, gasto mínimo y pedidos mínimos), sin
`limit`, `offset` ni fecha calculada. Al crear o actualizar, el Worker resuelve
el conjunto completo con la fecha UTC del servidor, excluye clientes archivados
y correos inválidos y escribe una copia en `campaign_recipients` con nombre y
correo snapshot. La campaña conserva ese snapshot hasta una actualización
explícita, que lo reemplaza dentro de la misma transacción.

La migración `0023_marketing_audience_filters.sql` es aditiva. Para mantener la
restricción histórica de la tabla, la selección segmentada se almacena
internamente como `all` junto con el filtro; el repositorio expone `segment` al
contrato y a la UI cuando el filtro está presente. Las filas existentes sin
filtro continúan siendo campañas `all`/`manual` compatibles.

## Consecuencias

- La UI solo escoge el filtro y muestra el conteo; nunca calcula ni muta la
  lista de destinatarios resuelta por el servidor.
- Cambiar el nombre, asunto o mensaje vuelve a resolver el segmento en el
  Worker, por lo que el snapshot refleja explícitamente el momento de la
  actualización.
- Los destinatarios congelados permiten preparar una futura confirmación,
  consentimiento y outbox sin introducir envío prematuro.
- El corte depende de Turso disponible y permanece local hasta un smoke
  autenticado y una autorización separada para staging.

## Fuera de alcance

No se configura proveedor de correo, outbox, envío, consentimiento/bajas,
atribución de respuestas o compras, R2, staging, producción ni migración de
datos reales.
