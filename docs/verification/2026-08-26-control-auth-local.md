# Verificación local — `/api/v1/control` autenticado

**Fecha:** 2026-08-26  
**Entorno:** rama de integración local  
**Alcance:** evidencia del contrato de control; no es smoke de staging.

## Resultado

El Worker responde de forma segura y determinista para la ruta privada:

- una solicitud sin `cf-access-jwt-assertion` devuelve `401` con el envelope
  de error `UNAUTHORIZED`;
- un JWT Access válido devuelve `200` con `{ authorized: true, request_id }`;
- un método distinto de `GET` devuelve `405`;
- la ruta no consulta Turso ni expone datos cuando la autenticación falla.

La respuesta autenticada fue comprobada en
`apps/api-worker/src/index.test.ts` mediante el mismo handler del Worker y un
JWT firmado por el fixture de pruebas. El test no usa credenciales reales ni
modifica servicios externos.

El smoke HTTP local a través del proxy Vite confirmó además `/api/v1/control`
con `401 UNAUTHORIZED` cuando no se presenta la assertion Access. El servidor
de salud local respondió `200`; no se incluyeron valores de `.dev.vars`.

## Evidencia automatizada

Comando ejecutado fuera del sandbox porque Vitest necesita crear procesos hijos
en Windows:

```text
pnpm.cmd --filter @publiex/api-worker test -- index.test.ts
Test Files  17 passed (17)
Tests       147 passed (147)
```

## Límites

Esta nota demuestra el contrato local y no certifica Access, Turso ni el Worker
remoto de staging. El smoke autenticado remoto continúa siendo un gate separado.

## Rollback

La nota es documental; eliminarla no cambia código, datos ni infraestructura.
