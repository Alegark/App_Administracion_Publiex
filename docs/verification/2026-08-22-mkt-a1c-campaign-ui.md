# Verificación MKT-A1c — UI de borradores de campaña

Fecha: 2026-08-22

## Alcance verificado

- Lista real de campañas en borrador mediante el cliente API aprobado.
- Estados de carga, error con reintento, vacío y contenido.
- Alta y edición de nombre, asunto, mensaje y selección `all`/`manual`.
- Búsqueda explícita de clientes y selección únicamente de registros con correo.
- Conteo manual exacto; la selección `all` delega la resolución al servidor y
  muestra el total confirmado después de guardar.
- Preview sin acciones de envío, resultados ni métricas sin backend.
- Recomposición responsive como tabla alineada en escritorio y filas verticales
  en móvil, sin `select` nativo ni overflow horizontal.

## Correcciones de revisión

Luna Max detectó que un conflicto `409` conservaba una revisión obsoleta, que
destinatarios snapshot podían quedar invisibles y que las respuestas tardías de
detalle/búsqueda podían publicar estado incorrecto. El mismo implementador:

- recuperó la revisión vigente conservando el borrador del usuario;
- mostró snapshots fuera de resultados como destinatarios removibles;
- cambió la carga inicial por búsqueda explícita con debounce;
- añadió coordinadores que invalidan respuestas obsoletas.

La revalidación Luna Max aprobó el diff sin hallazgos pendientes.

## Evidencia local

`pnpm.cmd check` aprobó:

- 21 rutas de estructura;
- lint con 0 errores y 1 warning preexistente de Fast Refresh;
- formato y typecheck;
- 275 pruebas;
- build, Wrangler dry-run y escaneo del bundle.

Desglose: contrato 20, dominio 4, UI 17, Admin UI 146 y Worker 88.

El detector mecánico de Impeccable no reportó hallazgos. La revisión local en
1440x900 y 393x852 no encontró overflow ni acciones de envío. Sin sesión local,
la API mostró correctamente el estado de error y la acción Reintentar; los
flujos autenticados permanecen pendientes de `staging`.

## Límites

No incluye migración remota, despliegue, proveedor de correo, outbox, envío,
resultados, atribución, métricas ni cambios en producción.
