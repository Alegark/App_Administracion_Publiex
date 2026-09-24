# Verificación — products-reports-bundle

- Fecha: 2026-09-24
- Alcance: cambios locales en `apps/admin-ui`, `apps/api-worker` y
  documentación; no hubo despliegues, migraciones remotas, cambios de
  `wrangler`/bindings/secretos ni escrituras en Cloudflare, Turso, R2, Access,
  Supabase o Vercel.

## Correcciones

1. **`variant_count` solo activas.** La lista admin
   (`product-repository` `LEFT JOIN product_variants`) cuenta
   `COUNT(CASE WHEN v.is_active = 1 THEN v.id END)`. El contador de la UI es
   operativo (variantes ofrecibles), no el total histórico de filas.
2. **Soft-delete de media sin huérfanos.** Tras el tombstone en
   `media_objects`, la misma transacción hace `DELETE FROM product_media` y
   reordena/portada solo las restantes. La limpieza R2 sigue leyendo
   tombstones en `media_objects`.
3. **Fecha de negocio en `America/Caracas`.** Helper compartido
   `apps/admin-ui/src/app/business-date.ts` con `Intl.DateTimeFormat`; usado en
   Informes (presets), Nuevo pedido, Cotizaciones y `quote-state`. SPECS §7.3
   + modelo de catálogo confirman la zona. No se tocó
   `customer-filters` (validación de calendario) ni analytics web (rango UTC).
4. **Filtro de categoría en informe de productos.** Confirmado: el
   `LEFT JOIN products` + `p.category_id = ?` excluye líneas con producto
   borrado. No hay `category_id_snapshot`; filtrar solo por
   `category_name_snapshot` es ambiguo (`categories.name` no es UNIQUE) y
   frágil ante renombres. **Sin cambio de código** — ver TODO/DECISION.
5. **Exportadores dinámicos.** `ReportsPage` carga `reports-pdf` /
   `reports-xlsx` con `import()` al exportar; estado de carga/error en la
   barra de exportación.
6. **`/catalog` lazy.** `App.tsx` usa `React.lazy` + `Suspense` para
   `PublicCatalogApp` (sin extracción ni borrado).

## TODO/DECISION

- **Informe productos / categoría:** añadir `category_id_snapshot` (o slug
  estable) en `order_items` vía migración futura para filtrar histórico sin
  depender del producto vivo ni del nombre actual.
- **Pendiente (fuera de alcance, extracción pública):** imágenes `null` del
  catálogo transitorio (`catalog-repository`) y media pública anónima →
  `Alegark/CatalogoPubliex`.

## Bundle (admin-ui build)

| Artefacto | Antes | Después |
|---|---|---|
| `index-*.js` | 745.00 kB (gzip 203.27) | 699.15 kB (gzip 187.97) |
| `PublicCatalogApp-*.js` | (en el index) | 29.63 kB (gzip 8.73) |
| `reports-xlsx-*.js` | (en el index) | 14.54 kB (gzip 6.40) |
| `reports-pdf-*.js` | (en el index) | 4.89 kB (gzip 2.53) |

`pnpm scan:bundle` pasó.

## Revisión visual local

Mock en `%TEMP%\publiex-visual-review-mock` (`:8787`) + Vite `:5173`. Sin
staging/producción.

- **1440×900 — Informes:** preset Hoy → `2026-09-24`/`2026-09-24`; Exportar
  PDF/Excel deshabilitan botones durante el `import()` dinámico y vuelven a
  «Vista previa lista».
- **1440×900 — Productos:** «2 variantes» en Banner (mock con
  `variant_count: 2`).
- **393×852 — Productos / Informes / `/catalog`:** catálogo público carga vía
  lazy (`PublicCatalogApp`); listado y shell responsive sin overflow
  horizontal evidente.

## Verificación

- Pruebas focales: variant_count, soft-delete media, business-date,
  exportación dinámica.
- Pipeline `pnpm check` aprobado: estructura, lint, formato, typecheck,
  84 + 10 + 24 + 428 + 413 pruebas (más 8 del inventariado), builds,
  Wrangler dry-run y escaneo del bundle. Sin despliegue.

## Rollback

Revertir el commit de este corte. No hay migraciones, datos ni recursos
remotos que restaurar.
