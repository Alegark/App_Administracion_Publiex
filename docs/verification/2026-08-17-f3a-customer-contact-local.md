# Verificación local F3-A — contacto de clientes y WhatsApp

**Fecha:** 2026-08-17
**Alcance:** implementación local de Clientes, contacto telefónico,
disponibilidad de WhatsApp, dirección, detalle, edición y responsive.
**Entorno:** árbol local de trabajo; no staging ni producción.

## PASS

- `pnpm.cmd check` terminó correctamente fuera del sandbox el 2026-08-17.
- El pipeline verificó:
  - estructura: 21 paths;
  - contrato: 11 tests;
  - dominio: 4 tests;
  - UI: 17 tests;
  - admin-ui: 28 tests;
  - Worker: 48 tests;
  - total: 108 tests;
  - lint;
  - formato;
  - typecheck;
  - builds;
  - Wrangler dry-run;
  - escaneo del bundle.
- Browser directo local:
  - modal y lista pasan en `1440x900` y `393x852`;
  - `document.scrollWidth = 393` en móvil;
  - tabs: `clientWidth = scrollWidth = 361`;
  - modal de `369 px` dentro del viewport móvil;
  - targets táctiles de `44 px`;
  - entrada inválida `123` muestra la copia exacta y conserva los datos;
  - dirección larga no desborda.
- La implementación local cubre cliente API/UI, lista, alta, ficha, edición,
  acción manual de WhatsApp y estados responsive. El servidor tiene archivo y
  notas; sus controles UI continúan pendientes.

## NOT VERIFIED

- La sesión local mostró `Sesión no validada` y la carga de la lista API falló.
- No se verificó end-to-end con sesión autenticada:
  - creación y recarga persistida;
  - selección y carga del detalle desde datos remotos;
  - edición y reemplazo de la ficha;
  - archivo y notas remotas;
  - apertura de `wa.me` con el teléfono persistido.
- No se verificó que el mismo corte local esté desplegado en staging.
- No se verificaron datos reales, producción, dominio, Supabase ni R2.

## BLOCKED

- La primera ejecución de tests/build dentro del sandbox quedó bloqueada por
  `Error: spawn EPERM` al iniciar el proceso auxiliar de esbuild.
- El rerun fuera del sandbox fue autorizado y pasó; no se interpreta el
  `EPERM` como fallo del producto.

## Cambios externos

No se hicieron deploys, migraciones remotas, commits, pushes, creación de
recursos ni mutaciones de servicios externos.

## Siguiente evidencia requerida

Completar primero búsqueda, archivo y notas en la UI. Después, con aprobación
separada, ejecutar un smoke autenticado en staging con datos
ficticios/sanitizados y registrar creación, recarga, detalle, edición, archivo,
notas y WhatsApp. Solo después de esa evidencia podrá revisarse el gate remoto
de F3-A.
