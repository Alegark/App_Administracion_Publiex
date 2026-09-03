# F8-A5 — Matriz transversal de integridad de mutaciones privadas

Fecha: 2026-09-02  
Entorno: local, SQLite efímera, sin escrituras remotas

## Objetivo

Comprobar, con una muestra transversal de las rutas privadas del Worker, que las
mutaciones no se ejecutan desde un origen externo, rechazan cuerpos con campos
desconocidos antes de reservar idempotencia, conservan la revisión optimista y
registran auditoría únicamente después de persistir correctamente.

## Cobertura

- 17 familias de mutación (Configuración, Página web, Clientes, Categorías,
  Productos, Cotizaciones, Pedidos, Pagos, Campañas y Plantillas) rechazaron un
  `Origin` externo con `403 FORBIDDEN` antes de Access o de leer el cuerpo.
- Nueve altas representativas con un campo desconocido devolvieron
  `400 VALIDATION_ERROR`; la base quedó con cero filas de `idempotency_keys` y
  `audit_log`.
- Un alta de Cliente se repitió con la misma clave y hash: devolvió el mismo
  identificador, no duplicó la fila ni la auditoría; una edición con `If-Match`
  obsoleto devolvió `409 REVISION_CONFLICT` sin sobrescribir el teléfono ni
  crear una auditoría adicional.
- Un fallo inyectado durante la auditoría de Categorías devolvió
  `503 SERVICE_UNAVAILABLE` y revirtió categoría, reserva de idempotencia y
  auditoría dentro de la transacción.

Durante la matriz se detectó que `isControlSettingsWriteRequest` aceptaba claves
extra y que la ruta legacy respondía `INTERNAL` para un cuerpo inválido. El
validador ahora aplica la allowlist exacta `key`/`value` y ambos errores usan el
contrato `VALIDATION_ERROR`; no se modificó la semántica de persistencia ni se
añadieron tablas.

## Verificación

El corte focal pasó:

```text
pnpm --filter @publiex/api-worker test -- --run apps/api-worker/src/index.test.ts -t F8-A5
39 archivos de prueba, 300 pruebas aprobadas
```

La verificación completa `pnpm check` pasó con 759 pruebas del workspace y 1 del
manifest (760 comprobaciones), estructura, lint, formato, TypeScript, builds,
Wrangler dry-run y escaneo del bundle. El dry-run solo mostró el aviso conocido
de `EROFS` al intentar escribir el log local; no hizo escrituras remotas.

## Alcance y rollback

No se tocaron CatalogoPubliex, Vercel, producción, staging, Gmail, R2 ni
secretos. El rollback es revertir el commit del corte; no hay migraciones ni
datos externos que restaurar.
