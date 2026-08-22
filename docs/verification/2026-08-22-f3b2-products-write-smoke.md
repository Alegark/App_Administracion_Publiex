# F3-B.2 — smoke autenticado de escritura de Productos

Fecha: 2026-08-22

## Entorno y alcance

- Staging protegido por Cloudflare Access.
- Turso staging con datos ficticios.
- Sin cambios en producción, Supabase ni web pública.
- Registro creado: `Smoke Producto CRUD Editado 20260822`.

## Flujo comprobado

1. Alta con categoría ficticia, precio USD 10.50, descripción, keywords,
   entrega 2–4 días, nota y disponibilidad 3.
2. Detalle de solo lectura con slug derivado y valores persistidos.
3. Edición a USD 12.75, keyword `editado` y base `Días calendario`.
4. Cambio independiente de Activo y Web.
5. Recarga completa: nombre, precio, keywords, entrega, disponibilidad y estados
   se conservaron.
6. Filtro `En web`: mostró únicamente el producto mientras estaba publicado.
7. Alta y recarga de una variante activa `50 x 70 cm`, precio USD 15.25,
   medidas `50 x 70 cm`, grosor 3 mm y color `Transparente`.
8. Alta y recarga de una oferta activa desde 10 unidades con descuento fijo de
   USD 1.25 por unidad.
9. Conflicto de revisión controlado con dos editores abiertos sobre la misma
   revisión: la primera edición guardó una nota temporal y la segunda edición
   obsoleta no pudo sobrescribirla.

## Hallazgo y corrección

Al ocultar el producto desde el filtro `En web`, el Worker persistía el cambio
pero la tarjeta seguía en el estado local. La causa fue que
`useProducts.replaceProduct` reemplazaba el resumen sin reevaluar el filtro
activo ni el total.

La corrección elimina el producto cuando deja de cumplir `web`, `interno` o
`encargo`, ajusta `total` y conserva el reemplazo en `todos`. Se añadieron casos
para estado error, producto ausente y disponibilidad `null`/`0`/positiva.

## Evidencia

- TDD: reproducción roja antes de la implementación mínima.
- Revisión Luna `max`: aprobada sin bloqueantes después de cubrir casos de borde.
- `pnpm.cmd check`: 236 tests, lint sin errores, formato, typecheck, builds,
  Wrangler dry-run, estructura y bundle scan aprobados. Permanece el warning
  previo de Fast Refresh en `CustomerDetailPage.tsx`.
- Worker staging: versión `f61ed8f8-1ed5-4ac9-abe8-222bda6abd47`.
- Repetición autenticada: al apagar Web, el filtro pasó de 1 a 0 productos y la
  tarjeta desapareció inmediatamente.
- Recarga autenticada del detalle: variante, oferta, precios, medidas, grosor,
  color y estados persistieron.
- Conflicto autenticado: el editor obsoleto mostró `El producto cambió en otra
  sesión. Se recargaron los datos más recientes; revisa y guarda de nuevo.`,
  recuperó la revisión vigente y descartó su descripción no guardada.

## Estado final y pendientes

El producto de smoke permanece en Turso staging, inactivo y solo interno, para
el siguiente corte; debe eliminarse durante la carga definitiva del catálogo.
La nota temporal usada en el conflicto fue restaurada a
`Datos ficticios de verificación.`. El smoke de Productos queda cerrado; el
siguiente corte vigente es el smoke autenticado de Clientes indicado en
`ROADMAP.md`.
