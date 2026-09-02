# F6-A2 — Persistencia local de la acción rápida de clientes

Fecha: 2026-09-02
Entorno: rama de integración local

## Alcance

Se verificó el recorrido de `Nuevo cliente` con el contrato HTTP del Worker y
una base SQLite efímera en memoria que recibe todas las migraciones del
repositorio. El corte no crea tablas ni rutas nuevas y no conecta staging,
producción, Turso remoto, R2, Gmail ni la aplicación pública.

## Recorrido cubierto

- La solicitud `POST /api/v1/customers` usa el mismo cuerpo de alta y una clave
  UUID de idempotencia, con Access simulado mediante el verificador existente.
- El reintento con el mismo cuerpo y la misma clave devuelve el mismo cliente;
  no crea un duplicado.
- Un handler nuevo sobre el mismo almacenamiento representa una recarga del
  proceso. `GET /api/v1/customers` conserva el cliente y `GET
  /api/v1/customers/:id` conserva sus datos de contacto.
- `GET /api/v1/dashboard?month=2026-08` lee el cliente persistido y expone la
  alerta/oportunidad `inactive-customers` con el agregado esperado.
- La prueba de Admin UI `CustomersPage.create-intent.test.tsx` complementa el
  corte comprobando que la acción rápida abre el modal, envía el payload al
  cliente API y solicita la recarga de la lista después de guardar.

## Verificación

- `apps/api-worker/src/index.test.ts`: prueba focal F6-A2, con SQLite efímera,
  todas las migraciones, autenticación, persistencia, recarga e idempotencia.
- Worker: 37 archivos y 290 pruebas en verde.
- Admin UI: 68 archivos y 341 pruebas en verde antes del cierre completo.

La prueba demuestra el tramo local UI → cliente API (en la prueba de UI) y
cliente API → Worker → SQLite (en la prueba de integración del Worker). No es
un smoke autenticado contra un Worker remoto ni una aprobación de despliegue.

## Límites y siguiente gate

La validación de cancelación/error/offline ya está cubierta por los formularios,
el guard de mutaciones y las pruebas de rutas existentes. Permanece pendiente
el smoke autenticado de la versión integrada en staging y la comprobación con
un conjunto de datos más amplio antes de marcar el gate extremo a extremo de
la fase como completado.

## Rollback

El corte solo añade cobertura de prueba y documentación. Revertir el commit no
requiere rollback de esquema, limpieza de datos ni cambios en servicios remotos.
