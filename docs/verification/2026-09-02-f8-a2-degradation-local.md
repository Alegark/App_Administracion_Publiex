# Verificación local F8-A2 — degradación segura ante dependencias indisponibles

**Fecha:** 2026-09-02  
**Entorno:** checkout local del repositorio administrativo, SQLite efímera y
dependencias R2 inyectadas; sin despliegue ni escrituras externas.

## Alcance

Se verificó el comportamiento accionable cuando una dependencia privada falla:

- Una lectura de Dashboard con Turso fallando devuelve `503 SERVICE_UNAVAILABLE`,
  `request_id` y un `ApiErrorBody` válido, sin SQL, tokens, correo ni el mensaje
  crudo de la excepción.
- Una mutación de Configuración con la transacción fallando no devuelve un objeto
  de éxito ni una confirmación de guardado; conserva el mismo límite sanitizado.
- La lectura de un PDF histórico con R2 fallando devuelve `503` uniforme sin
  exponer la clave R2, credenciales ni PII.
- Dashboard e Informes muestran error con botón **Reintentar** y recuperan los
  datos al volver la dependencia.
- El editor de pedidos conserva el borrador y no llama `onSaved` cuando el
  Worker responde `503` al guardar.

## Pruebas ejecutadas

```text
pnpm exec vitest run apps/api-worker/src/index.test.ts \
  apps/admin-ui/src/features/dashboard/Dashboard.degradation.test.tsx \
  apps/admin-ui/src/features/reports/ReportsPage.degradation.test.tsx \
  apps/admin-ui/src/features/orders/NewOrderPage.test.tsx
```

Resultado focal: **4 archivos, 68 pruebas, todas aprobadas**.

La suite nueva de Worker valida la forma estricta mediante `isApiErrorBody`,
`SERVICE_UNAVAILABLE`, `request_id` y ausencia de contenido interno. Las suites
de UI montan los componentes reales con `happy-dom`; no sustituyen el flujo por
fixtures de presentación ni realizan llamadas a servicios externos.

## Límites del corte

Esto prueba la contención local de fallos inyectados y la recuperación explícita.
No sustituye un incidente real de Cloudflare, Turso o R2, ni cierra los gates de
rate limiting, HSTS, alertas/retención de logs, despliegue o restauración. F8
general permanece abierto hasta completar esos gates separados.
