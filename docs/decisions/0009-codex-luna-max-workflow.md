# 0009 — Flujo Codex con Luna max y Sol documental

Fecha: 2026-08-28  
Estado: aceptada por el dueño

Modificada parcialmente el 2026-09-01 por
`0013-git-delivery-workflow.md`: commit, push, pull request e integración del
corte verificado tienen autorización permanente. Los límites sobre despliegue,
servicios, datos, infraestructura y secretos permanecen vigentes.

La operación Git mecánica posterior al cierre técnico corresponde al responsable
de entrega; no reabre la revisión ni requiere repetir el razonamiento del código.

## Decisión

La implementación continúa exclusivamente dentro de Codex. GPT-5.6 Luna con
razonamiento `max` es el único modelo que implementa código, ejecuta pruebas,
revisa el diff y aplica sus correcciones durante un corte.

Sol no implementa ni opera servicios. Sol `medium` se usa únicamente para
preparar o corregir planes y documentos cuando el dueño lo solicita de forma
expresa. El agente principal de Codex conserva la integración, las aprobaciones
y cualquier operación externa autorizada.

## Motivo

- Evitar cambios de contexto y agentes innecesarios.
- Reservar el consumo de Sol para planificación que realmente lo requiera.
- Mantener una sola identidad con contexto completo durante implementación,
  revisión y corrección.
- Conservar el control humano sobre Cloudflare, Turso, R2, secretos, datos y
  despliegue; la entrega Git ordinaria se rige por la decisión 0013.

## Consecuencias

- OMP, Ox Alpha y DeepSeek dejan de ser el flujo vigente; sus archivos pueden
  permanecer como evidencia histórica, pero no gobiernan tareas nuevas.
- No se crean revisores, auditores o agentes de recuperación adicionales.
- Un corte no pasa a Luna hasta tener alcance, archivos, dependencias,
  aceptación, verificación, riesgos, rollback y fuera de alcance cerrados.
- La aprobación de código local no autoriza operaciones remotas salvo el cierre
  Git expresamente acotado por la decisión 0013.
- El responsable de entrega no reabre el corte durante el cierre Git: ante
  conflictos, checks fallidos, divergencia o cambios no aprobados devuelve el
  trabajo al implementador/revisor técnico.

## Rollback

El dueño puede cambiar la asignación de modelos mediante una nueva decisión.
Ese cambio debe actualizar `AGENTS.md`, `ROADMAP.md` y esta decisión antes de
iniciar otro corte; no se sustituye un modelo automáticamente.
