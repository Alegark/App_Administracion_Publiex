# F6-B/F6-C — Smoke autenticado de Informes y exportes en staging

Fecha de ejecución: 2026-09-01 (hora local; Cloudflare registra el 2026-09-02
UTC)

Worker: `publiex-admin`

URL: <https://publiex-admin.publiex.workers.dev/reports>

Sesión: Cloudflare Access autenticada

Versión Wrangler: `4b0b7adc-e4b7-43e4-84b2-c3cc950ee873`

Commit del Worker: `2b0751e`

## Datos y alcance

El informe se consultó con el fixture sintético de operación comercial ya
presente en staging. Ventas mostró un total vendido de `$1.23`, total cobrado
de `$1.23`, saldo `$0.00` y un pedido; no se expusieron nombres, correos ni
otros datos de clientes reales. No se crearon ni modificaron fixtures durante
este corte.

Se recorrieron las cuatro categorías conectadas al endpoint privado
`GET /api/v1/reports`:

- Ventas.
- Productos.
- Clientes.
- Pagos.

Cada categoría mostró su preview, período y los tres controles de exportación.
Se activaron `Exportar CSV`, `Exportar Excel` y `Exportar PDF` en las cuatro
categorías. CSV y XLSX se generan en el navegador desde el snapshot visible;
PDF abre la impresión del navegador para guardar bajo demanda. No se añadió un
endpoint de persistencia ni se guardó ningún PDF en Turso/R2.

## Responsive y consola

Con viewport explícito de `393×852`, cada una de las cuatro pestañas conservó
el preview y los controles de exportación. En todas:

- `body.scrollWidth = 378` y `documentElement.scrollWidth = 378`.
- `documentElement.clientWidth = 378`.
- No hubo overflow horizontal.
- Los logs del navegador para `error` y `warn` terminaron en `[]`.

## Verificación automatizada relacionada

El pipeline completo `pnpm check` quedó en verde después del cambio de
Configuración que se desplegó junto con este smoke: 64 pruebas de
`api-contract`, 10 de `domain`, 19 de `ui`, 324 de `admin-ui`, 271 de
`api-worker` y 1 de inventario; typecheck, lint, formato, build, dry-run de
Wrangler y escaneo del bundle correctos.

La construcción local ya cubría los bytes de CSV (BOM, metadatos, escape y
fórmulas) y XLSX (paquete OOXML y protección contra fórmulas) en
`reports-export.test.ts` y `reports-xlsx.test.ts`; este documento añade la
comprobación de que los controles conectados funcionan con datos del Worker en
staging.

## Límites y rollback

Este corte no prueba una exportación de un conjunto masivo, ni cambia la tasa,
los filtros almacenados o datos de negocio. No se tocaron migraciones,
producción, Supabase, R2 ni proveedores externos. Para revertir el Worker puede
restaurarse la versión anterior
`1b7b1b0c-3797-4f82-b24a-039d7d33e9e2`.
