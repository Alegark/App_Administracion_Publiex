# Shell-A2 — Smoke autenticado de búsqueda global en staging

Fecha de ejecución: 2026-09-01 (hora local; Cloudflare registra el 2026-09-02
UTC)

Worker: `publiex-admin`

URL: <https://publiex-admin.publiex.workers.dev/>

Sesión: Cloudflare Access autenticada

Versión Wrangler: `4b0b7adc-e4b7-43e4-84b2-c3cc950ee873`

Commit del Worker: `2b0751e`

## Resultados de búsqueda y selección profunda

Se usó la búsqueda global con fixtures sintéticos ya existentes, sin crear ni
modificar datos:

- `F4A2 Smoke` encontró el producto `F4A2 Smoke Product 20260831`; al
  seleccionarlo abrió el registro en Productos con su editor identificado.
- `00001` encontró el pedido sintético `00001`; al seleccionarlo abrió el
  detalle con estado `Entregado`, línea, pago USD y saldo `$0.00`.
- `00002` encontró la cotización sintética `00002`; al seleccionarla abrió el
  detalle con estado `Abierta`, revisión, línea y total `$1.23`.
- `codex-no-result-20260902` mostró el estado vacío de búsqueda sin fallar.

La selección usa los identificadores estables de cada resultado y conserva las
rutas de detalle/edición correspondientes. Staging no contiene clientes
registrados (`0 clientes`), por lo que no se inventó un cliente ni se dejó un
registro adicional para forzar esa variante; la selección profunda de Clientes
queda pendiente hasta contar con un fixture controlado o datos autorizados.

## Responsive y consola

Con viewport explícito de `393×852`, Producto, Pedido y Cotización conservaron
su destino profundo sin overflow horizontal. Los valores medidos fueron:

- Producto: `body/document/client = 394/394/394` px.
- Pedido y Cotización: `body/document/client = 378/378/378` px.

Los tres casos reportaron `overflow=false`. El estado sin resultados también
conservó la interfaz. Los logs del navegador para `error` y `warn` terminaron
en `[]`.

## Alcance y rollback

Este corte valida lectura, navegación, selección por ID y estados vacío/error;
no ejecuta mutaciones desde los registros. No se tocaron migraciones,
producción, Supabase, R2 ni datos reales. El rollback inmediato es la versión
anterior `1b7b1b0c-3797-4f82-b24a-039d7d33e9e2`.
