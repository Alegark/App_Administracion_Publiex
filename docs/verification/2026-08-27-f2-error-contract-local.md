# F2 residual — Contrato uniforme de errores local

Fecha: 2026-08-27  
Entorno: local, rama de integración  
Alcance: contrato `ApiErrorBody`, respuesta central del Worker y validación del
query del dashboard

## Entregado

- Allowlist de `ApiErrorCode` y `ApiValidationRule` en
  `packages/api-contract/src/api-errors.ts`.
- Guard estricto para errores y sus incidencias por campo, con límites de
  longitud y máximo de 20 entradas.
- `errorResponse` filtra incidencias, limita mensajes y conserva el
  `request_id` sin incluir cuerpo, SQL, tokens ni PII.
- `GET /api/v1/dashboard` comunica `field`, `rule` y mensaje accionable cuando
  sus parámetros son desconocidos, repetidos o inválidos.
- Respuestas sin `issues` permanecen compatibles.

## Verificación

```text
pnpm.cmd check
git diff --check
```

Resultado: correcto.

- estructura: 21 paths requeridos;
- lint: 0 errores, con el warning preexistente de Fast Refresh en
  `CustomerDetailPage.tsx:70`;
- formato y typecheck: correctos;
- tests: 43 contrato + 10 dominio + 17 UI + 235 Admin UI + 173 Worker = 478;
- build Vite y Wrangler dry-run: correctos;
- escaneo de bundle: 3 archivos sin marcadores de secretos;
- `git diff --check`: correcto.

Las pruebas focales verifican el guard del contrato y la respuesta de query del
dashboard. No se afirma smoke autenticado, staging, producción ni inspección
visual automatizada.
