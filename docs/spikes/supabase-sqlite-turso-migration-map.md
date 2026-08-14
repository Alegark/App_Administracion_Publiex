# Mapa de migración Supabase → SQLite → Turso

> **Estado: evidencia histórica, no plan vigente.** ADR-0002 reemplazó SQLite
> operativo y la réplica selectiva por Turso Cloud como base única y R2 para
> archivos. Conservar matrices y hallazgos de origen; rehacer el destino y el
> cutover según `ROADMAP.md`. No ejecutar los cortes descritos aquí.

> Fecha: 2026-08-11
> Tipo: análisis de solo lectura y documentación.
> Autoridad: no autoriza implementar, instalar, migrar, desplegar ni modificar servicios.
> Estado: decisiones del dueño incorporadas (2026-08-11); el dueño mantiene la migración en pausa y no autoriza extraer datos de la página hasta tener todo montado y aprobado. Cada corte de implementación requiere aprobación explícita antes de ejecutarse.

## 0. Decisión del dueño sobre ejecución (2026-08-11)

- La migración se mantiene en pausa: **no se extrae, exporta ni copia nada de la página/Supabase** hasta que el sistema esté completo, montado y aprobado.
- El mapa siguiente es plan de trabajo, no autorización. El corte 1 (exportador de inventario) tampoco se ejecuta sin aprobación explícita y separada.
- Supabase y la web permanecen intactos como fuente actual y rollback.

## 1. Objetivo y principio de diseño

Pasar del Supabase actual (PostgreSQL + Storage) a un modelo de dos almacenes de la misma familia:

```text
SQLite local (operación)   ->   Turso / SQLite-libSQL (subconjunto público)   ->   Web
```

- SQLite local es la fuente operativa autoritativa de V1.
- Turso contiene solo el subconjunto que la web necesita: catálogo público, variantes, imágenes/metadatos, keywords, descuentos, tasa y banners.
- Supabase se conserva intacto como rollback hasta el cutover aprobado y validado.
- Ningún dato privado (clientes, pedidos, cotizaciones, pagos, notas, auditoría, configuración, credenciales) viaja a Turso ni al navegador.

## 2. Inventario de origen

Fuente: `docs/spikes/current-supabase-inventory.md`, esquema Drizzle de la rama `agent/publish-catalog-updates` (commit `9f8f229`) y XLSX `Exportacion_Datos/export-productos-publiex-2026-08-10.xlsx`.

| Tabla Supabase | Filas | Destino en el nuevo modelo | Tratamiento |
| --- | ---: | --- | --- |
| `categories` | 7 | `categories` (SQLite + Turso) | remapear a UUID conservando slug |
| `products` | 36 | `products` + tablas hijas | normalizar JSON/arrays a tablas relacionales |
| `banners` | 1 | `banners` en área Web del administrativo | metadata pública; binario aparte |
| `exchange_rate` | 1 | `exchange_rates` vigente, actualización manual | tasa vigente |
| `analytics_events` | 23 | sin importar a local | queda en el runtime web |
| `users` | 1 | sin importar | credenciales nuevas en el administrativo; no copiar hash |
| `sessions` | 2 | descartar | sesiones transitorias; se regeneran |
| `login_attempts` | 0 | descartar | se reimplementa rate limiting local |

| Bucket | Objetos | Destino |
| --- | ---: | --- |
| `products` | 59 | export binario con checksum; metadata en `product_images` |
| `banners` | 1 | export binario con checksum; metadata en `banners` |

## 3. Matriz de migración campo a campo

Convención: `origen -> transformación -> SQLite -> payload público Turso`.

### 3.1 `categories` (7 filas)

| Supabase | Transformación | SQLite | Turso |
| --- | --- | --- | --- |
| `id` serial | descartar como PK; conservar trazabilidad | `legacy_id` integer nullable | no publicar |
| — | generar UUIDv7 | `id` UUIDv7 PK | `id` |
| `name` | sin cambio | `name` text not null | `name` |
| `slug` | conservar exacto; unique | `slug` text unique not null | `slug` |
| `created_at` | Venezuela → UTC | `created_at` | `created_at` |
| — | default al importar: activa | `is_active` boolean | solo categorías activas |

### 3.2 `products` (36 filas)

| Supabase | Transformación | SQLite | Turso |
| --- | --- | --- | --- |
| `id` serial | descartar como PK; conservar | `legacy_id` integer nullable unique | no publicar |
| — | generar UUIDv7 | `id` UUIDv7 PK | `id` |
| `name` | sin cambio | `name` text not null | `name` |
| `slug` | conservar exacto; estable para web | `slug` text unique not null | `slug` |
| `description` | importar tal cual, incluso `Descripcion en construccion` (21 casos) | `description` text nullable | `description` |
| `category_id` | remapear vía mapa `legacy_id -> UUID` | `category_id` UUID FK | `category_id` |
| `base_price` numeric(10,2) | decimal → unidades menores exactas (×100); cero se presenta `Gratis` | `base_price_minor_usd` integer not null | `base_price_minor_usd` |
| `delivery_time` text | normalizar a días calendario; conservar frase original en staging | `lead_time_min_days`, `lead_time_max_days`, `lead_time_basis`, `lead_time_note` | texto derivado |
| `stock_quantity` integer | señal simple de disponibilidad; cero = por encargo; NO inventario | `web_available_quantity` integer nullable | `web_available_quantity` |
| `keywords` text[] | una fila por valor, conservando orden y normalizado | `product_keywords` (76 asociaciones) | `product_keywords` (búsqueda y SEO) |
| `images` text[] | una fila por URL, conservando orden (1–5 por producto) | `product_images` (59) | metadata + URL |
| `sizes` jsonb | adaptador a variantes; ver §4 | `product_variants` (99) | `product_variants` |
| `discount_tiers` jsonb | una fila por nivel; monto fijo por unidad; solo nivel más alto | `quantity_discounts` (8 niveles en 5 productos) | `quantity_discounts` |
| `discount_threshold`, `discount_percent` | solo staging/auditoría; V1 no crea descuento porcentual | no operativo | no publicar |
| `created_at`, `updated_at` | Venezuela → UTC | timestamps | timestamps |

### 3.3 `banners` (1 fila)

| Supabase | Transformación | SQLite/Turso |
| --- | --- | --- |
| `id` serial | `legacy_id` + UUIDv7 | `banners.id` |
| `storage_path` | normalizar a `storage_key` + `remote_url` tras exportar binario | `banners.storage_key`, `banners.image_url` |
| `product_id` | remapear a producto destino | `banners.product_id` (UUID) |
| `position` | conservar | `banners.position` |
| `created_at` | UTC | `banners.created_at` |

Decisión del dueño (2026-08-11): los banners son parte de la web y se administran desde el área Web del administrativo. Se añade la entidad `banners` al modelo local y al subset público Turso; `SPECS.md` se actualiza en el corte correspondiente.

### 3.4 `exchange_rate` (1 fila)

| Supabase | Transformación | SQLite/Turso |
| --- | --- | --- |
| `id` serial | `legacy_id` + UUIDv7 | `exchange_rates.id` |
| `key` | conservar `default` | `exchange_rates.key` unique |
| `usd_to_bs` numeric(12,4) | entero con escala fija 4 (×10000); presentación Bs con 2 decimales | `rate_bs_per_usd_minor4` integer |
| `updated_at` | UTC | `updated_at` |

Decisión del dueño (2026-08-11): la tasa se actualiza manualmente desde el administrativo, igual que en la web; una fila vigente (`key = default`) sin historial automático en V1. USD y Bs se muestran con 2 decimales (ej. `$10.50`, `100.50 BsF`) y se persisten como enteros de escala fija, sin floats.

### 3.5 `analytics_events` (23 filas)

Decisión del dueño (2026-08-11): los eventos quedan en el runtime web; el administrativo no importa los 23 eventos y usa datos locales de ventas/pedidos para el dashboard. Además, el administrativo incluye una copia del apartado de presupuestos (generador de cotización/PDF auditado) como parte de la Fase 4 del roadmap.

### 3.6 `users`, `sessions`, `login_attempts`

No se migran. Decisión del dueño (2026-08-11): credenciales locales nuevas; no copiar `password_hash`, `token_hash` ni sesiones. El administrativo usa su propio esquema (`users`, `roles`, `permissions`, `sessions`, `authorized_devices`).

## 4. Conversión de `products.sizes` JSON a `product_variants`

Cada elemento de `sizes`:

```json
{
  "name": "Pega",
  "price": 0,
  "measurements": "5 x 9 cm",
  "acrylicThicknessCm": 0.2,
  "acrylicColor": "Transparente"
}
```

| JSON legacy | Transformación | `product_variants` |
| --- | --- | --- |
| posición en el array | índice 1-based | `sort_order` (unique por producto) |
| `name` | conservar sin reinterpretar (medidas, formatos, orientación, configuración, acabado, reparación) | `name` text not null |
| `price` | decimal → unidades menores (×100); cero = `Gratis` válido | `price_minor_usd` integer ≥ 0 |
| `measurements` | conservar texto; NO parsear ancho/alto/profundidad | `measurements_text` text nullable |
| `acrylicThicknessCm` | cm → mm exacto (0,2 → 2; 0,3 → 3) | `acrylic_thickness_mm` integer nullable |
| `acrylicColor` | texto libre; no cerrar enum (hoy solo `Transparente`) | `acrylic_color` text nullable |
| — | default: activa | `is_active` boolean |

Reglas verificadas:

- 14 productos con 1 variante, 20 con varias; máximo 11; 2 productos sin variantes usan precio base (`escalera`, `juego-de-bases`).
- La variante gratuita `Pega` de `reparacion-cubos` es dato confirmado: se conserva como `0` y se muestra `Gratis`.
- Diferencias base/primera variante (3 casos) se reportan, no se corrigen: `hablador-pared-atornillado` (4 vs 3), `reparacion-cubos` (10 vs 0), `carteleras-14` (80 vs 70).
- `unique (product_id, sort_order)`; `unique (product_id, name)` solo tras confirmar que no hay nombres repetidos legítimos.

## 5. Conversión de arrays `images` y `keywords`

### `images` text[] → `product_images`

| Origen | `product_images` |
| --- | --- |
| índice en el array (1-based) | `sort_order`; orden 1 = portada |
| URL Supabase | `legacy_source_url` (conservar aunque deje de funcionar) |
| path normalizado | `storage_key` |
| export binario futuro | `local_path` + checksum |
| URL publicada | `remote_url` (después de elegir proveedor) |
| estado | `sync_status` enum (local/pendiente/sincronizado/error) |

No guardar BLOB. No bloquear la importación por enlaces rotos: se validan con HEAD/checksum y se reportan.

### `keywords` text[] → `product_keywords`

| Origen | `product_keywords` |
| --- | --- |
| índice en el array | `sort_order` |
| valor original | `value` (conserva mayúsculas y acentos) |
| derivado | `normalized_value` (minúsculas, sin acentos, espacios normalizados); unique por producto |

Decisión del dueño (2026-08-11): la web usa keywords en búsqueda pública y SEO; `product_keywords` entra al subset Turso (corte 4).

## 6. Orden de exportación e importación (respetando FKs)

1. Backup completo Supabase y snapshot de conteos + checksums (evidencia de control).
2. Exportar `categories` y construir mapa `legacy_id -> UUIDv7`.
3. Exportar `products` remapeando `category_id`.
4. Expandir `sizes` → `product_variants` conservando orden.
5. Expandir `images` → `product_images` conservando orden y URL legacy.
6. Expandir `keywords` → `product_keywords` con valor original y normalizado.
7. Expandir `discount_tiers` → `quantity_discounts`.
8. Exportar `banners` remapeando `product_id`.
9. Exportar `exchange_rate` como tasa vigente.
10. Exportar binarios de `products` (59) y `banners` (1) con SHA-256, tamaño, MIME y path.
11. Validar contra los conteos de control: 7 / 36 / 99 / 59 / 76 / 8, más 59+1 objetos.
12. Emitir reporte de excepciones; no corregir datos silenciosamente.

El XLSX es control cruzado, no fuente: la fuente de verdad de la migración es Supabase + Storage; el XLSX sirve para detectar divergencias.

## 7. Subset público Turso

Se publica:

- `categories` activas;
- `products` con `is_web_visible = true`;
- `product_variants` activas de productos visibles;
- `product_images` (metadata + `remote_url`);
- `product_keywords` (búsqueda pública y SEO);
- `quantity_discounts` activos;
- tasa vigente;
- `banners`.

Nunca se publica:

- clientes, pedidos, cotizaciones, pagos, notas, campañas, auditoría, configuración privada, sesiones, usuarios ni intentos de login;
- datos que solo existen en V1 futuro (se define `sync_outbox` para que el publicador solo emita `entity_type` autorizados).

La web no recibe credenciales de Turso: lee vía backend/server functions/API con contrato versionado (`packages/api-contract`).

## 8. Plan de ensayo, cutover, convivencia y rollback

### Ensayo

- Export a staging (sin tocar producción).
- Import a SQLite de desarrollo.
- Comparación automatizada de conteos, FKs, checksums, casos `Gratis`, señales de stock y diferencias base/primera variante.
- Validación de URLs de imagen (resolubles vs rotas) sin bloquear.

### Convivencia

- La web mantiene su fuente actual (Supabase) mientras se valida el subset Turso.
- El contrato/API permite alternar fuente detrás de configuración (Supabase ↔ Turso) sin reescribir la web.
- Supabase permanece intacto; el riesgo RLS se registra como transitorio y no se mitiga sin propuesta aparte aprobada.

### Cutover

- Solo tras aprobación explícita del dueño.
- Actualizar web al nuevo backend; probar catálogo, variantes, `Gratis`, descuentos, tasa, carrito/WhatsApp, imágenes, banners y analítica.
- Retirar el panel `/admin` antiguo después de validar que el administrativo local cubre sus funciones.

### Rollback

- Mientras Supabase no se elimine, rollback = volver la configuración web a Supabase y pausar escrituras Turso.
- El administrativo local sigue operando offline sin depender de la web.
- Supabase se elimina solo después del período de rollback acordado y validado.

## 9. Decisiones del dueño (2026-08-11)

1. **Moneda:** USD y Bs con 2 decimales (`$10.50`, `100.50 BsF`); persistencia en enteros de escala fija, sin floats.
2. **Tasa:** actualización manual desde el administrativo (igual que la web); una fila vigente; escala fija 4 para el valor interno; presentación con 2 decimales.
3. **Defaults de importación:** recomendación adoptada: los 36 productos activos y visibles (`is_active = true`, `is_web_visible = true`); las categorías activas.
4. **Analytics:** quedan en el runtime web; no se importan al administrativo. El administrativo incluye copia del apartado de presupuestos (Fase 4).
5. **Banners:** parte de la web; se administran desde el área Web del administrativo; entidad `banners` en SQLite + subset Turso.
6. **Keywords:** la web las usa en búsqueda y SEO; `product_keywords` entra al subset Turso.
7. **Imágenes (pendiente de elección, no bloquea el corte 1):** Turso no almacena binarios; las opciones son conservar Supabase Storage como puente temporal, o migrar a Cloudflare R2 / Vercel Blob / S3-compatible con URLs públicas. Recomendación: conservar Supabase Storage mientras se valida la migración y decidir con evidencia de coste antes del corte 4.
8. **Credenciales:** login local nuevo; no migrar hash web.
9. **Tiempos de entrega:** normalizar a días calendario; conservar la frase original en staging.
10. **Slugs/timestamps:** conservar slugs exactos; convertir timestamps Venezuela → UTC.
11. **Descripciones:** los 21 productos con `Descripcion en construccion` se importan tal cual y se marcan para revisión editorial.

Pendiente de decisión: proveedor de imágenes (punto 7); se resuelve antes del corte 4.

## 10. Cortes de implementación propuestos (requieren aprobación individual)

- Corte 1 — exportador de inventario en modo lectura: snapshot de esquema, conteos, checksums y datos a staging; reporte de validación. No escribe en ningún sistema productivo.
- Corte 2 — SQLite local: migraciones versionadas + schema de catálogo + importador + comparación de conteos/integridad.
- Corte 3 — imágenes: exportación binaria con checksum y mapeo a `product_images`.
- Corte 4 — Turso: schema del subset + publicador selectivo + contrato/API web con fuente alternable.
- Corte 5 — cutover controlado con rollback validado y retiro progresivo del panel antiguo.

Cada corte incluye: cambio exacto, archivos/servicios afectados, alternativas, riesgos, coste, rollback y verificación, antes de ejecutarse.

### Detalle del corte 1 (pendiente de aprobación del dueño)

- **Objetivo:** producir una snapshot verificable de Supabase (esquema, relaciones, conteos, checksums y datos de catálogo) en staging local, sin modificar Supabase.
- **Archivos afectados (nuevos):** `scripts/export-inventory/` con exportador de solo lectura, `docs/spikes/inventory-export-report.md` y fixtures de staging bajo `docs/references/` o carpeta de staging ignorada.
- **Fuera de alcance:** escribir en Supabase, Turso, SQLite productivo, Vercel o GitHub; migrar datos; elegir SDK; crear proyectos con coste.
- **Riesgos:** bajo; requiere credenciales de lectura; no escribe datos. Riesgo residual: exponer datos sensibles si el exportador no filtra; se limita a esquema + catálogo + binarios.
- **Verificación:** conteos esperados 7/36/99/59/76/8 y 59+1 objetos; checksums de binarios; `pnpm verify:structure` y `pnpm lint`.
- **Rollback:** eliminar el directorio de staging; Supabase permanece intacto.

## 11. Criterios de aceptación del mapa

- [x] Cada tabla y bucket actual tiene destino, transformación o descarte justificado.
- [x] SQLite autoritativa diferenciada de la réplica/subconjunto Turso.
- [x] Conteos esperados (7/36/99/59/76/8 y 59+1 objetos) e integridad referencial definidos.
- [x] Manejo de `sizes`, imágenes, keywords, tasa, variantes, `Gratis` y disponibilidad documentado.
- [x] Rollback operativo que mantiene Supabase intacto hasta aprobación del cutover.
- [x] Decisiones no resueltas enumeradas como preguntas concretas (§9).
- [x] Propuesta de primer corte sin ejecutar (§10).
- [x] No hay cambios en código, bases, buckets, dependencias, despliegues ni repositorios externos.

## 12. Evidencia y verificación pendiente

- Rama web baseline: `agent/publish-catalog-updates` (`9f8f229`), sincronizada con `origin` el 2026-08-11.
- Copia coordinada: `D:\Programacion y Proyectos\Programacion IA\CatalogoPubliex\PrototipoCatalogo`.
- GitHub CLI reautenticado como `Alegark`; sin push ni PR.
- Falta probar extremo a extremo WhatsApp, analítica, uploads y PDF (requiere acceso controlado) y cerrar el mapa con la verificación del corte 1.
