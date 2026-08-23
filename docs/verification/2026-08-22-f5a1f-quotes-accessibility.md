# F5-A1f — accesibilidad y formato monetario de Cotizaciones

Fecha: 2026-08-22

## Alcance aplicado

- Se sustituyó el segundo `<main>` del editor por una región identificada; la
  aplicación conserva un único landmark principal.
- El cierre de una cotización usa el `Modal` compartido con semántica modal,
  Escape, foco inicial en la razón opcional y restauración de foco al cancelar.
- Después de confirmar el cierre, el foco pasa al título estable del detalle
  porque el botón `Cerrar` deja de existir al cambiar el estado a `closed`.
- `Gratis` queda reservado a precios unitarios cero. Subtotales, descuentos,
  IVA y totales cero se presentan como `$0.00`.
- `happy-dom` se añadió solo como dependencia de desarrollo de Admin UI para
  probar el comportamiento real del foco; no entra en el bundle de producción.

## Verificación

- La prueba montada con React DOM comprueba foco inicial, Escape, Cancelar y
  confirmación exitosa mediante `document.activeElement`.
- La suite de Admin UI pasa 165 pruebas; el pipeline completo pasa 318 pruebas
  entre contratos, dominio, UI, Admin UI y Worker.
- `pnpm.cmd check` aprueba estructura, lint, formato, TypeScript, pruebas,
  builds, Wrangler dry-run y escaneo del bundle. Lint conserva únicamente el
  warning preexistente de Fast Refresh en `CustomerDetailPage.tsx`.
- El navegador local verificó el editor en 1440x900 y 393x852: un solo `<main>`,
  los cuatro importes del resumen en `$0.00` y sin overflow horizontal.
- El revisor Luna `max` aprobó el diff después de dos correcciones dirigidas a
  cobertura interactiva y aislamiento de la restauración de foco.

## Límites y rollback

- No se modificaron contratos, esquema, API, datos, Cloudflare, Turso, R2,
  Supabase ni la web pública.
- No hubo despliegue. Staging continúa en la versión documentada por F5-A1e.
- El rollback local consiste en revertir los cambios de los componentes y
  pruebas de Cotizaciones y retirar `happy-dom` de Admin UI y del lockfile.

## Resultado

F5-A1f queda cerrado localmente. El próximo corte propuesto es F5-B1, sujeto a
una aprobación separada antes de modificar contrato, esquema o implementación.
