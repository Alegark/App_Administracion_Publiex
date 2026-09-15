# 0013 — Entrega Git obligatoria por corte

Fecha: 2026-09-01  
Estado: aceptada por el dueño

## Contexto

`main` permaneció en el scaffold inicial mientras
`codex/f3a-clientes-core` acumuló Clientes, Productos, Marketing, operación
comercial, R2, documentos y UI. `codex/f3b2-products` quedó abierta con una
implementación anterior de Productos y media. No había pull requests, por lo
que el nombre de las ramas dejó de representar su alcance y varios cortes
verificados solo se respaldaban cuando el dueño lo solicitaba manualmente.

## Decisión

- `main` será la fuente integrada y verificada del repositorio administrativo.
  No equivale a producción ni activa un despliegue por sí sola.
- La regla original de ramas usó el formato `codex/<id-del-corte>-<slug>`.
  Desde 2026-09-15, por indicación del dueño, cada corte nuevo usa una rama
  corta creada desde `main` con un nombre descriptivo y un prefijo neutral,
  como `fix/...`, `feat/...` o `docs/...`; no se usa `codex/` en ramas nuevas.
- La definición de terminado incluye: revisión del diff, ausencia de secretos y
  artefactos, documentación/evidencia necesaria, `pnpm check`, verificación de
  navegador cuando exista UI, commit convencional, push y pull request.
- El cierre Git se realiza desde la terminal integrada de la app de Codex con
  `git` y GitHub CLI (`gh`), sin abrir el navegador para redactar, crear o
  actualizar el PR. Antes de esas operaciones se comprueba `gh auth status`; si
  falta autenticación, se pide al dueño completar `gh auth login` y luego se
  continúa por CLI. El navegador solo se usa para ese login si GitHub lo exige
  o para la revisión visual de una UI.
- Existe autorización permanente del dueño para que Luna complete commit, push,
  creación/actualización del PR, integración sin squash y eliminación de la
  rama cuando el PR corresponde exactamente al plan aprobado, no tiene
  conflictos y todos los gates están verdes.
- Después de que el implementador y el revisor técnico cierren implementación,
  correcciones y verificación, el responsable de entrega ejecuta el tramo
  mecánico de Git. Solo inspecciona el estado/diff aprobado, commitea, pushea,
  gestiona el PR, espera checks, integra y elimina la rama. No vuelve a analizar
  todo el proyecto.
- Si el cierre exige editar archivos, resolver conflictos, interpretar un fallo,
  escoger entre cambios o repetir una revisión técnica, el responsable de
  entrega se detiene y devuelve el corte al implementador/revisor técnico.
- No existe autorización permanente para `force-push`, rebase destructivo,
  descarte de cambios, mezcla de trabajo ajeno, deploy, migraciones remotas,
  infraestructura, datos, credenciales o secretos.
- Staging y producción se promueven por SHA exacto mediante sus propios gates.
  El estado de una rama no demuestra el estado de un entorno.

## Cierre de las ramas históricas

1. Integrar `codex/f3a-clientes-core` en `main` mediante pull request después de
   revalidar el pipeline.
2. Conservar el commit `42e6165` de `codex/f3b2-products` mediante una etiqueta
   de archivo antes de retirar la rama. Su editor, select personalizado,
   alineación responsive, motion y media están sustituidos por implementaciones
   posteriores; su migración de media antigua no se fusiona.
3. Eliminar las ramas local y remota solo después de comprobar la integración y
   las referencias de respaldo.
4. Retomar los pendientes de Clientes, Productos u otros módulos en ramas nuevas
   creadas desde `main`; no reabrir las ramas históricas.

## Motivo

- Evitar que una rama con nombre de módulo se convierta en integración general.
- Mantener GitHub actualizado aunque el dueño deje un corte ejecutándose solo.
- Hacer revisable cada conjunto de cambios y conservar un punto de rollback.
- Separar versionado del código de despliegues y operaciones externas.
- Evitar repetir razonamiento costoso en comandos Git deterministas una vez
  cerrado el trabajo intelectual del corte.

## Fallos y rollback

- Si el pipeline, la revisión visual o el PR fallan, la rama permanece abierta y
  no se integra.
- Si `main` diverge o hay conflictos, Luna se detiene y reporta; no fuerza la
  historia.
- Un merge incorrecto se revierte con un commit nuevo. No se usa `reset --hard`
  ni se reescribe una rama compartida.
- La etiqueta de archivo permite recuperar la rama antigua de Productos sin
  incorporarla al código vigente.
