# Smoke local de runtime — 2026-09-03

## Alcance

Se levantaron temporalmente el Worker local en `127.0.0.1:8787` y el shell
Vite en `127.0.0.1:5187`. La comprobación fue de solo lectura: no se usaron
credenciales para mutar datos, no se desplegó y no se escribieron Turso, R2 ni
archivos del repositorio.

## Resultado

- `GET http://127.0.0.1:8787/api/v1/health` respondió `200` con JSON.
- `GET http://127.0.0.1:8787/api/v1/session` respondió `401`, como corresponde
  sin una sesión de Access local.
- `GET http://127.0.0.1:5187/` respondió `200` y entregó el documento Vite con
  `#root` y módulo JavaScript.
- La navegación local a `/products` renderizó el shell, las pestañas, filtros,
  estado vacío/error y el botón de reintento. Sin sesión, la consulta de
  productos respondió `401` y la UI mostró el estado no autenticado en vez de
  afirmar que se guardó información.
- El árbol de accesibilidad del shell no mostró overflow ni controles nativos
  inesperados durante la lectura.

## Límite de esta evidencia

El smoke no acredita datos de negocio, filas reales ni mutaciones porque la
sesión local no está autenticada. El flujo autenticado de staging y la
migración de los 78 objetos del inventario siguen requiriendo sus gates
independientes.
