# Verificación local CUS-A1 — Resumen operativo de clientes

**Fecha:** 2026-08-30<br>
**Entorno:** local, rama `codex/f3a-clientes-core`<br>
**Alcance:** contrato `CustomerSummary`, agregación del Worker y lista responsive de Clientes.

## Resultado

CUS-A1 queda cerrado localmente. `GET /api/v1/customers` ahora devuelve, para
cada cliente no archivado, `order_count`, `total_spend_minor`,
`balance_minor` y `last_purchase_date`. Las métricas se calculan en una
subconsulta agregada de `orders` por `customer_id`; los importes permanecen en
centésimos enteros de USD y la fecha corresponde a la última `business_date`.
Los clientes sin pedidos reciben ceros y `null` sin alterar la respuesta de su
ficha ni exponer dirección, ciudad o notas.

La lista de Clientes dejó de presentar ceros, guiones o estados de saldo
fijos. Las columnas de pedidos, comprado, saldo y última compra muestran los
valores del resumen, usan la moneda activa y conservan una cuadrícula estable
en escritorio; en móvil se transforman en pares etiqueta/valor compactos. Las
pestañas `Con saldo` y `+6 meses sin comprar` filtran los mismos campos y
presentan el estado vacío cuando corresponde.

## Verificaciones ejecutadas

- `pnpm.cmd test` — 5 paquetes, 77 archivos de prueba, 617 pruebas aprobadas
  (13/60 contrato, 1/10 dominio, 1/17 UI, 54/292 admin-ui y 29/238 Worker).
- `pnpm.cmd lint` — aprobado; conserva únicamente el warning preexistente de
  Fast Refresh en `CustomerDetailPage.tsx`.
- `pnpm.cmd format:check` — aprobado.
- `pnpm.cmd typecheck` — aprobado para los paquetes con TypeScript.
- `pnpm.cmd build` — aprobado; incluye build de admin UI y `wrangler deploy
  --dry-run --outdir dist` sin publicar.
- Prueba focal `CustomersListPanel` — 292 pruebas admin-ui aprobadas, incluida
  la comprobación de valores agregados y columnas.
- Prueba focal `CustomerRepository` — incluida en las 238 pruebas del Worker;
  confirma dos pedidos, suma de importes/saldos, última fecha y ausencia de
  campos privados.
- `git diff --check` — se ejecutará antes del commit.

## Revisión visual

El conector de navegador no estuvo disponible en esta sesión, por lo que no se
realizó un smoke visual interactivo. La cobertura disponible para este corte es
la cuadrícula CSS responsive, el render SSR de `CustomersListPanel` y el
pipeline automatizado; queda pendiente repetir el recorrido manual en
escritorio y 393 px cuando el navegador local esté conectado.

## Límites y rollback

Este corte es local y aditivo. No crea migraciones, bases SQLite operativas,
recursos Turso/R2, secretos, despliegues ni cambios en la web pública. La
agregación usa las tablas existentes de Turso y conserva el contrato de detalle
`Customer` separado del resumen.

El rollback consiste en revertir el commit de CUS-A1, que agrupa contrato,
repositorio, UI, pruebas y esta evidencia; la lista volvería a sus valores
placeholder sin alterar pedidos ni clientes almacenados.
