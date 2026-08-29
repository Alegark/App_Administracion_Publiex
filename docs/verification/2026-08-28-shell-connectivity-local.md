# Verificación local — Shell-A3 conectividad del navegador

**Fecha:** 2026-08-28  
**Entorno:** árbol local de integración; sin cambios en staging, producción o la web pública

## Alcance

- `useServiceHealth` inicia en `offline` cuando el navegador informa que no hay
  red; en caso contrario conserva el estado `checking` mientras consulta el
  endpoint de salud.
- El evento `offline` cancela la solicitud pendiente, evita estados obsoletos y
  muestra `Sin conexión` mediante el indicador existente.
- El evento `online` vuelve a consultar `/api/v1/health` y solo presenta
  `Disponible` o `Servicio degradado` cuando la respuesta aún corresponde a la
  solicitud vigente.
- Cada solicitud tiene su propio `AbortController` y temporizador; una
  respuesta anterior no puede limpiar ni sobrescribir el temporizador de una
  comprobación posterior.
- No se añadieron escrituras automáticas, SQLite, outbox local, reintentos de
  mutaciones, credenciales ni cambios de infraestructura.

## Archivos principales

- `apps/admin-ui/src/app/useServiceHealth.ts`
- `apps/admin-ui/src/app/useServiceHealth.test.tsx`

## Verificación

Prueba focal y typecheck:

```text
pnpm.cmd --filter @publiex/admin-ui test -- --run src/app/useServiceHealth.test.tsx
pnpm.cmd --filter @publiex/admin-ui typecheck
```

Resultado: correcto. La suite de Admin UI queda en 251 pruebas; las pruebas
focales cubren la transición a `offline`, la nueva consulta después de
`online` y el descarte de respuestas obsoletas.

Pipeline integrado:

```text
pnpm.cmd check
```

Resultado: correcto. Estructura (21 rutas), lint (0 errores), formato,
TypeScript, 512 pruebas (47 api-contract, 10 domain, 17 ui, 251 admin-ui y
187 Worker), build Vite, Wrangler dry-run y escaneo del bundle terminan
satisfactoriamente. Se conserva únicamente el warning no bloqueante de Fast
Refresh ya existente en `CustomerDetailPage.tsx`; el build mantiene el aviso
conocido de chunk mayor a 500 kB.

No hubo navegador automatizado disponible en esta ejecución, por lo que esta
nota no afirma un smoke visual autenticado. La comprobación visual pendiente
debe confirmar la etiqueta en escritorio, móvil y durante una pérdida real de
conectividad.

## Seguridad y rollback

- El hook solo consulta el endpoint existente; el navegador no recibe
  credenciales de Turso ni R2.
- Las solicitudes abortadas no cambian datos ni confirman mutaciones.
- Para revertir el corte, retirar los listeners `online/offline`, el control de
  secuencia y la prueba focal; el indicador puede volver a consultar una sola
  vez al montar.
