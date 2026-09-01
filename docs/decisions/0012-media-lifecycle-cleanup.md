# 0012 — Eliminación coordinada de media y documentos en Turso y R2

- Estado: aprobada y verificada en staging para media; el protocolo de
  documentos PDF está verificado localmente; lote/migración y política pública
  siguen fuera de este corte
- Fecha: 2026-09-01
- Relacionado con: `SPECS.md` secciones 16, 24, 27 y 28; F4-A2 y F5-B2f-online

## Contexto

Turso conserva las referencias, metadatos y estados de los archivos, mientras
R2 conserva los binarios. Eliminar primero el objeto de R2 puede dejar una
referencia rota; eliminar primero solo la fila puede dejar un objeto huérfano
si el proveedor falla. Además, reemplazar una imagen necesita protegerse de
revisiones obsoletas y reintentos del navegador.

El mismo límite aplica a `document_files`: los PDFs privados generados desde
snapshots usan `pending_delete` y `delete_failed`, conservan `r2_key` solo en
el Worker y requieren una reconciliación durable con el scope del entorno.

## Decisión

Las operaciones de reemplazo, retirada de media y borrado lógico del banner
usan un protocolo de dos fases:

1. Dentro de una transacción de Turso se actualiza la relación, se marca el
   objeto anterior como `pending_delete` y se registra la auditoría.
2. Después del commit se intenta `R2.delete(r2_key)` desde el Worker. Si falla,
   el estado pasa a `delete_failed`; la misma clave de idempotencia puede
   reintentarse sin repetir la mutación lógica. Si no hay binding, queda
   `pending_delete` para un limpiador futuro.

El reemplazo de banner usa `PUT` con `If-Match`; la retirada usa `DELETE` sobre
la media concreta, también con revisión e idempotencia. El cliente nunca recibe
`r2_key` ni credenciales. El Worker incluye un reconciliador programado cada
cinco minutos: selecciona un lote acotado (máximo 25) filtrado por
`MEDIA_BUCKET_SCOPE`, conserva el orden estable por `updated_at,id`, intenta
eliminar cada objeto de R2. El tombstone se conserva en `pending_delete` después
de un borrado exitoso para mantener la auditoría; un error de R2 lo pasa a
`delete_failed`. Una ausencia de binding se registra como `deferred`; un error
de Turso no rechaza el evento programado y deja el tombstone para el siguiente
intento.

La reconciliación de `document_files` reutiliza el mismo lote, scope, estados,
reintento idempotente y aislamiento del evento programado. El cron ejecuta ambos
selectores contra el binding privado del entorno; una falla de uno se registra
sin convertir el evento en un rechazo no manejado del otro.

## Consecuencias

- Una respuesta `503` después del commit significa que el dato quedó
  desacoplado de la imagen anterior y que la limpieza debe reintentarse; no se
  presenta como si el cambio no hubiera ocurrido.
- Los estados `pending_delete` y `delete_failed` permiten auditar y reconciliar
  sin exponer binarios ni claves internas.
- Los artefactos PDF siguen el mismo protocolo sin crear una segunda ruta de
  confianza ni una migración destructiva; el cierre remoto de su cron requiere
  un smoke operativo separado.
- R2 debe aceptar eliminaciones repetidas de forma segura y el Worker debe
  conservar la misma clave de idempotencia durante el reintento.
- El selector multipart real y el reconciliador programado se verificaron en
  staging con un fixture aislado; la prueba del reconciliador confirmó que el
  filtro de scope no toca tombstones de otros entornos.
- La ruta de fallo de transporte se cubre de forma determinista en el handler
  y en el scheduled handler (el error se registra y el proceso termina sin
  perder el tombstone). No se inyectó una indisponibilidad de red en el servicio
  Turso porque la configuración disponible no expone un interruptor seguro para
  bloquear lecturas/escrituras.

## Alternativas descartadas

- Borrar R2 antes de confirmar Turso: puede romper referencias activas si la
  transacción falla.
- Borrar la fila y olvidar el objeto: deja huérfanos sin auditoría ni ruta de
  recuperación.
- Exponer una URL R2 o hacer que el navegador elimine archivos: filtra el
  límite de confianza y evita autorización, idempotencia y auditoría server-side.
