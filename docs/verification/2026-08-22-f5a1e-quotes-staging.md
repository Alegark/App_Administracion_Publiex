# F5-A1e — cotizaciones verificadas en staging

Fecha: 2026-08-22

## Alcance aplicado

- Se aplicó de forma atómica la migración aditiva `0013_quotes` sobre Turso
  staging.
- Se desplegó el commit `895e2fb` en el Worker `publiex-admin` como versión
  `ff11f722-bd7a-4a1e-b2c4-1c4d8c72835a`.
- Cloudflare Access mantuvo el Worker protegido y el smoke se ejecutó con una
  sesión autenticada y datos exclusivamente ficticios.
- No se modificaron producción, Supabase, la web pública ni R2.

## Evidencia del esquema y despliegue

- `schema_migrations` registra `0013`.
- Existen `document_sequences`, `quotes`, `quote_items` y `quote_events`.
- La secuencia `quote` quedó inicializada en `next_value = 1` con padding 5.
- La versión anterior del Worker,
  `1508d255-ee5b-4c72-8386-28951630da54`, quedó disponible como referencia de
  rollback del código desplegado.
- El shell autenticado cargó el asset vigente `index-8qhMRs7T.js`. La primera
  pestaña abierta antes del deploy conservaba el asset anterior en memoria;
  una navegación nueva obtuvo el shell actual. Access responde sin caché al
  acceso no autenticado.

## Smoke funcional autenticado

Se creó la cotización ficticia `00001` con una línea personalizada, cantidad 2,
precio unitario USD 10.50 y total USD 21.00.

- Alta: persistió contacto personalizado, email ficticio, dirección, producto,
  categoría, cantidad y dinero exacto.
- Recarga: la lista volvió a mostrar `00001`, una línea, estado Abierta y
  USD 21.00 desde el API/Turso.
- Edición: las notas persistieron y la revisión avanzó de 1 a 2.
- Cierre: el estado cambió a Cerrada y la revisión avanzó a 3.
- Reapertura: el estado volvió a Abierta y la revisión avanzó a 4.
- Concurrencia: dos editores cargaron la revisión 4. El primero persistió la
  revisión 5; el segundo recibió el aviso de conflicto, conservó su borrador y
  solo cargó el valor ganador al pulsar `Cargar versión vigente`.
- El registro final permanece abierto en revisión 5 y conserva la nota
  `[SMOKE] ganador de concurrencia`.

## Verificación visual y límites

- La superficie desplegada se recorrió con lista, editor y detalle reales, sin
  datos demo ni acciones inertes.
- La revisión Luna `max` comprobó staging en 1440x900 y 393x852 sin overflow y
  aprobó el resultado funcional/responsive.
- Quedaron tres hallazgos no bloqueantes para un microcorte posterior: sustituir
  el `<main>` anidado del editor, completar semántica/foco/Escape del diálogo de
  cierre y mostrar `$0.00` —no `Gratis`— en descuentos e IVA iguales a cero.
- Conversión a pedido, PDF, adjuntos e imágenes siguen fuera de alcance.

## Drift preexistente detectado

La comprobación previa mostró que el checksum remoto de
`0011_product_media.sql` no coincide con el archivo local actual. Las tablas
remotas de media existen con una forma histórica distinta. No se alteraron ni
se reinterpretaron en este corte porque `0013_quotes` es independiente. Antes
de PRO-03/R2 debe reconciliarse el historial mediante una decisión y una
migración aditiva; nunca se debe reescribir la migración ya aplicada.

## Resultado

F5-A1e queda aprobado funcionalmente y en responsive en staging para lista,
alta, recarga, detalle, edición, cierre, reapertura y conflicto optimista. Antes
de iniciar Pedidos se recomienda cerrar los tres ajustes acotados de semántica,
diálogo y formato cero. Conversión y documentos permanecen gates separados.
