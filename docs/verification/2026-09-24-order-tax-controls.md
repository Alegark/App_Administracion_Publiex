# Verificación — controles de IVA en pedidos

- Fecha: 2026-09-24
- Alcance: `apps/admin-ui` (resumen de `NewOrderPage`, pruebas y estilos);
  documentación; no hubo despliegues, migraciones remotas, cambios de
  `wrangler`/bindings/secretos ni escrituras en Cloudflare, Turso, R2, Access,
  Supabase o Vercel.

## Comportamiento

1. **Resumen del pedido.** Tras «Descuento general», el panel muestra checkbox
   IVA y, si está activo, el campo «Tasa IVA (%)» (0–100, dos decimales). La
   fila «IVA estimado» y el total siguen `calculateQuote` de `@publiex/domain`.
2. **Alta.** Al cargar recursos se consulta `getDocumentSettings()`; si responde,
   precarga `tax_enabled` y `tax_rate_basis_points`. Si falla o la respuesta no
   pasa validación, queda IVA desactivado y tasa 0 sin bloquear el formulario.
3. **Edición.** Los valores del pedido hidratado mandan; guardar envía
   `tax_enabled` y `tax_rate_basis_points` vigentes en UI.
4. **Validación.** Tasa inválida (>100 %, vacía, más de dos decimales) bloquea
   guardar con el mismo patrón de error inline del formulario.

## Pruebas

- `NewOrderPage.test.tsx`: precarga desde documentos (16 %), fallback sin IVA si
  settings falla, conservación de IVA al editar (checkbox marcado), bloqueo con
  101 %.

## Revisión visual local

Mock en `%TEMP%\publiex-visual-review-mock` (`:8787`, con
`GET /api/v1/control/documents` válido — tres secuencias — y `POST /api/v1/orders`)
+ Vite `:5173`, sin staging/producción.

- **1440×900:** Banner ×1, IVA 16 % → Subtotal `$10.00`, IVA estimado `$1.60`,
  Total estimado `$11.60`; desactivar IVA oculta tasa/IVA estimado y total `$10.00`.
- **393×852:** mismo resumen completo visible (scroll al panel); total estimado
  presente; checkbox con área táctil ≥44px.

## Gates

- `pnpm check` aprobado: estructura, lint, formato, typecheck, 84 + 10 + 24 +
  431 + 418 pruebas (más 8 del inventariado), builds, Wrangler dry-run y escaneo
  del bundle. Durante admin-ui vitest aparecieron avisos `ECONNREFUSED :3000`
  (pruebas de red opcionales); la suite terminó en verde.

## Rollback

Revertir el merge del PR; no hay cambios de esquema ni datos.
