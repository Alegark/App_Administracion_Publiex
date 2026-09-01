# ADR-0005 — Contrato uniforme de errores y validación por campo

- Estado: aceptada para el corte local F2 residual
- Fecha: 2026-08-27
- Relacionado con: `AGENTS.md`, `SPECS.md` §3.4 y `ROADMAP.md`

## Contexto

El Worker ya devolvía códigos y `request_id`, pero cada cliente interpretaba
errores con lecturas parciales y no existía una forma común de comunicar qué
campo o regla había fallado. Enriquecer mensajes sin límites podía filtrar
detalles internos o PII.

## Decisión

- `packages/api-contract/src/api-errors.ts` define la allowlist de códigos,
  reglas, límites y los guards `isApiErrorBody`/`isApiValidationIssue`.
- `errorResponse` del Worker acepta incidencias opcionales solo para
  `VALIDATION_ERROR`, filtra entradas inválidas, limita a 20 elementos y acota
  mensajes a 240 caracteres.
- El dashboard devuelve una incidencia segura para parámetros desconocidos,
  repetidos o con formato inválido. Las demás rutas mantienen compatibilidad:
  `issues` sigue siendo opcional y no se inventan detalles que el validador no
  conoce.
- El contrato no cambia el estado de negocio ni crea un sistema de logs; el
  `request_id` existente sigue siendo el único correlador público.

## Consecuencias

- La UI puede mostrar errores de validación por campo cuando una ruta los
  proporcione sin acoplarse a mensajes internos.
- Las respuestas antiguas sin `issues` siguen siendo válidas.
- El corte es local: no cambia staging, producción, Access, Turso remoto, R2,
  Supabase ni la web pública.

## Verificación y rollback

- Tests de contrato cubren forma válida, regla no permitida y `issues` en código
  no validable.
- Tests del Worker verifican la incidencia del parámetro `month`.
- `pnpm.cmd check` y `git diff --check` deben quedar en verde.
- Rollback: eliminar el archivo de contrato, retirar el parámetro opcional y
  restaurar el bloque anterior de `errorResponse`; no requiere migración.
