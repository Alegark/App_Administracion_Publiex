# 0014 — Generación de PDF bajo demanda

- Estado: aprobada e implementada localmente; deploy y purga remota pendientes
- Fecha: 2026-09-01
- Relacionado con: `SPECS.md` secciones 16 y 27; `docs/STYLE.md` secciones 50–51;
  F5-B2f-PDF, F5-B2f-online y `docs/decisions/0012-media-lifecycle-cleanup.md`

## Contexto

El flujo F5-B2f-online llegó a crear un PDF en el navegador, subirlo al
Worker, guardar el binario en R2 y registrar metadata en `document_files` de
Turso. La verificación de staging demostró que ese protocolo funciona, pero el
PDF es una representación derivada de una cotización o recibo cuyo snapshot ya
es la fuente histórica. Conservar dos representaciones aumenta almacenamiento,
obliga a reconciliar tombstones y puede dejar un PDF visualmente desactualizado
si cambia la plantilla.

## Decisión

Los PDFs generados de cotizaciones y recibos son efímeros para la aplicación:

1. Turso conserva el documento comercial, sus importes, líneas y snapshots
   inmutables.
2. El navegador construye el PDF desde ese snapshot únicamente al descargarlo,
   imprimirlo o solicitar una entrega. El generador trabaja en memoria, crea
   un Blob temporal y revoca su URL al terminar.
3. La UI no muestra `Guardar en documentos`, no lista PDFs guardados y no sube
   bytes PDF a R2.
4. El POST de `/api/v1/documents/{quote|receipt}/{id}/files` permanece
   autenticado, pero responde `410 DOCUMENT_PERSISTENCE_DISABLED` antes de
   consumir multipart, consultar Turso, llamar R2 o crear una idempotencia.
5. La migración `0027_document_files` y las rutas autenticadas GET, contenido y
   DELETE se mantienen temporalmente para atender artefactos históricos. La
   reconciliación programada sigue siendo un mecanismo de compatibilidad, no
   una vía para crear documentos nuevos.

El envío futuro por correo o WhatsApp debe generar el mismo PDF de forma
transitoria para la entrega; no se crea una excepción de almacenamiento.

## Consecuencias

- Se reduce el almacenamiento y desaparecen nuevas filas/objetos PDF derivados.
- Cambios posteriores de plantilla se reflejan al regenerar; no se promete
  igualdad byte a byte con una plantilla o logo que cambie.
- Un usuario puede conservar el archivo descargado en su dispositivo, pero ese
  archivo queda fuera del almacenamiento y control de Publiex.
- Los artefactos creados antes de esta decisión siguen necesitando inventario,
  retirada y purga por entorno/scope. No se debe eliminar `0027` ni borrar filas
  como atajo.
- El contador `completed` del reconciliador acredita intentos de `R2.delete`,
  no una cola vacía: el tombstone se conserva para auditoría y el gate de purga
  debe verificar inventario de objetos.

## Alternativas descartadas

- Mantener `Guardar en documentos`: duplica una representación derivada y
  contradice la regla de almacenamiento solicitada.
- Eliminar de inmediato la tabla y todas las rutas: rompería enlaces y retiros
  de artefactos históricos sin un inventario remoto ni rollback seguro.
- Responder solo `405 METHOD_NOT_ALLOWED`: no comunica al cliente antiguo que
  la persistencia fue retirada; `410` expresa la desaparición intencional del
  recurso.

## Rollback

El rollback del corte es revertir el código y la UI; no requiere restaurar
datos porque no elimina la migración, filas ni objetos existentes. Reactivar el
POST solo puede hacerse mediante un corte explícito que vuelva a aprobar la
persistencia y sus gates de R2/Turso.
