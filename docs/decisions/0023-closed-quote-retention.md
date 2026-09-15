# 0023 — Retención y purga segura de cotizaciones cerradas

Fecha: 2026-09-14
Estado: aceptada por el dueño para RET-A1

## Contexto

La cotización cerrada conserva valor comercial para consultas, auditoría y
referencias de documentos. El histórico comercial puede crecer sin límite si
no existe una política de retención, pero eliminar una cotización abierta,
convertida o vinculada a un pedido rompería el flujo operativo. La regla
anterior de conservar todas las cotizaciones cerradas queda sustituida por una
política explícita y reversible a nivel de proceso.

## Decisión

- Solo el propietario modifica la política. Sus opciones de retención son `1`,
  `3`, `6`, `12`, `24` meses o `Nunca`; el valor inicial es `12` meses. La
  gracia es independiente y ofrece `7`, `15`, `30` o `60` días; el valor
  inicial es `30` días. El plazo comercial se calcula en UTC desde
  `quotes.closed_at` con ajuste calendario para fin de mes.
- `quote_retention_settings` conserva ambas políticas, revisión y guarda diaria.
  `quotes.retention_state`, `retention_marked_at` y `retention_purge_at`
  representan la fase de gracia sin agregar un estado comercial nuevo. La
  migración aditiva `0042_quote_retention_grace.sql` añade la configuración y
  fija para los pendientes históricos la fecha que correspondía a la gracia
  original de siete días.
- El cron existente `*/5 * * * *` ejecuta el trabajo como máximo una vez por
  día UTC. Primero marca como `pending_purge` las cotizaciones `closed` cuyo
  plazo venció. La marca fija `retention_purge_at` sumando la gracia vigente al
  instante de marcar; después de esa fecha se purgan lotes deterministas de
  hasta 50 filas. Cambios posteriores de gracia solo afectan nuevas marcas y
  no mueven fechas ya advertidas.
- Cada purga ocurre dentro de la transacción Turso: vuelve a comprobar estado,
  ausencia de `orders.source_quote_id`, registra el número en el ledger,
  actualiza el agregado mensual, crea la auditoría mínima, deja los
  `document_files` en `pending_delete` para la reconciliación R2 y elimina la
  cotización. `quote_items`, `quote_events` y guards COT-A3 se eliminan por
  sus cascades existentes.
- `quote_number_history` no tiene una FK a `quotes` intencionalmente: sus
  números son reservas append-only y permanecen aunque la cotización se
  purgue. El ledger conserva solo identificadores de actor con formato
  pseudónimo; un correo u otro texto libre se descarta para no crear un
  archivo permanente de PII. El registro y el agregado no contienen snapshots
  de cliente, contacto ni dirección.
- Cerrar una cotización inicia siempre `retention_state = 'active'`. Reabrirla
  limpia la marca y la devuelve a `open`; si una orden aparece vinculada antes
  del lote, las consultas de marca y purga la excluyen.
- `QUOTE_RETENTION_ENABLED` es un flag independiente del resto de settings.
  Apagado detiene marcas y purgas nuevas, pero no reconstruye filas ya
  eliminadas. El rollback consiste en apagar el flag y desplegar una versión
  compatible; las tablas, el historial de números y los agregados se conservan.

## Seguridad y operación

El endpoint de configuración usa el límite privado existente y revisión
optimista. Cualquier administrador autenticado puede leer el resumen para que
la pantalla de Settings siga disponible; solo el propietario puede ejecutar
el `PUT`. El job no recibe solicitudes del navegador: se ejecuta desde el
scheduled handler autenticado por el runtime del Worker y usa un request id de
cron. La transacción y la guarda diaria hacen que los reintentos y dos ticks
concurrentes sean idempotentes. El proceso no auto-cierra cotizaciones, no
procesa `open`/`converted`, no toca órdenes ni recibos y nunca purga datos de
producción desde el corte de staging.

La UI muestra el conteo de candidatas, la próxima ejecución y la fecha efectiva
más próxima, advierte que el borrado final es irreversible y explica que los
meses desde `closed_at` y la gracia son dos plazos distintos.

## Consecuencias

La retención libera filas comerciales antiguas de staging y, posteriormente,
de producción cuando exista un gate independiente. La consulta histórica de
números y los agregados mensuales siguen disponibles, mientras que PDFs R2
requieren que el reconciliador procese sus tombstones. No existe recuperación
automática de una cotización purgada; restaurarla requeriría un procedimiento
de backup aprobado fuera de este corte.
