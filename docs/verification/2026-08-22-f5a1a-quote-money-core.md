# F5-A1a — núcleo monetario de cotizaciones

Fecha: 2026-08-22

## Alcance verificado

- Cálculo documental en USD mediante enteros seguros en unidades menores.
- Precio aplicado, descuento por cantidad y ajuste manual de línea con límites
  que impiden importes negativos.
- Precio `0` conservado como válido y líneas gratuitas excluidas del reparto de
  descuento general.
- Descuento general limitado al subtotal y distribuido proporcionalmente por
  mayor resto, con desempate estable por `sort_order`.
- IVA opcional expresado en basis points, restringido al rango `0..10000`.
- Componentes calculados expuestos para su futura persistencia como snapshots.

## Evidencia

- `@publiex/domain`: 10/10 pruebas.
- `pnpm.cmd check`: aprobado con 283 pruebas totales, lint sin errores, formato,
  TypeScript, builds, Wrangler dry-run y escaneo del bundle.
- Lint conserva el warning no bloqueante preexistente de Fast Refresh en
  `CustomerDetailPage.tsx`.
- Revisión Luna `max`: dos hallazgos medios corregidos por el mismo
  implementador y revalidación final aprobada.

## Límites y siguiente paso

Este corte no crea esquema, repositorio, API, UI, secuencia humana, conversión a
pedido, PDF ni despliegue. El siguiente corte es F5-A1b: persistencia local de
cotizaciones, secuencia, snapshots, estados, revisión optimista y auditoría.

No se modificaron Turso, Cloudflare, R2, Supabase ni la web pública.
