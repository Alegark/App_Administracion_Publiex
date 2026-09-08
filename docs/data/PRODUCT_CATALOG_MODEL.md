# Modelo del catálogo de productos

> Nota de arquitectura 2026-08-13: este modelo se persiste en Turso Cloud. R2
> almacena los binarios y este modelo conserva sus keys, metadata y orden. Los
> campos legacy de sincronización deben traducirse a estados de publicación.

> Fuente analizada: `Exportacion_Datos/export-productos-publiex-2026-08-10.xlsx`
> Validado: 2026-08-10
> Alcance: catálogo exportado contrastado con la web y la rama
> `agent/publish-catalog-updates`. La auditoría posterior de Supabase/storage
> está en `../spikes/current-supabase-inventory.md`; este archivo conserva solo
> el modelo derivado del XLSX.

## Resumen de la evidencia

- 36 productos con IDs legacy entre 1 y 39; faltan 22, 26 y 27, lo cual es válido y no debe “corregirse”.
- 7 categorías.
- 99 variantes, conservando orden por producto.
- 59 imágenes; todos los productos tienen al menos una.
- 76 asociaciones de palabras clave.
- 8 niveles de descuento pertenecientes a 5 productos.
- No hay slugs duplicados, relaciones huérfanas, categorías faltantes ni URLs de imagen duplicadas.
- Las hojas relacionales y las copias JSON coinciden como mecanismos de respaldo; el modelo operativo nuevo debe ser relacional.
- La web actual usa `products.sizes` como JSON y arrays para imágenes/keywords; el administrativo objetivo los normaliza mediante migración, no mediante una reescritura inmediata de la web.
- La rama activa ya valida precios de variante como `nonnegative` y muestra `Gratis` para cero.

## Decisión principal

La entidad debe llamarse `product_variants`, no `product_sizes`.

El campo legacy “Tamaño” contiene conceptos distintos:

- medidas (`5 x 9 cm`, `30x30x15cm`);
- formatos (`Carta`, `Tabloide`);
- orientación (`Horizontal`, `Vertical`);
- configuración (`4 niveles`, `6 Bolsillos`);
- acabado/forma (`Plano`, `Elevado`);
- reparación o componente (`Pega`, `Tapa`, `Lateral`).

La UI puede usar “Tamaños y variantes”, pero la base no debe asumir que toda variante es una dimensión.

## Tablas objetivo

### `categories`

| Campo | Tipo conceptual | Regla |
|---|---|---|
| `id` | UUIDv7 | Identidad nueva; no reutilizar el entero legacy |
| `legacy_id` | integer nullable | Trazabilidad de importación |
| `name` | text | Requerido |
| `slug` | text unique | Requerido; conservar slug actual durante migración |
| `is_active` | boolean | Default definido antes de importar |
| `created_at`, `updated_at` | UTC timestamp | Convertir desde hora Venezuela cuando exista fuente |

### `products`

| Campo | Tipo conceptual | Regla |
|---|---|---|
| `id` | UUIDv7 | PK nueva |
| `legacy_id` | integer nullable unique | IDs 1–39 con huecos permitidos |
| `category_id` | UUID FK | Categoría requerida para los 36 registros actuales |
| `name` | text | Requerido |
| `slug` | text unique | Requerido y estable para web |
| `description` | text | Puede estar incompleta; no generar contenido automáticamente |
| `base_price_minor_usd` | integer exacto | Precio explícito del producto; no float |
| `lead_time_min_days` | integer nullable | Derivado solo cuando la frase sea inequívoca |
| `lead_time_max_days` | integer nullable | Derivado solo cuando la frase sea inequívoca |
| `lead_time_basis` | enum | `calendar_days`, `business_days` o `unspecified` |
| `lead_time_note` | text nullable | Preserva frases como “aproximadamente” |
| `is_active` | boolean | Estado interno; no derivar de `Stock` |
| `is_web_visible` | boolean | Visibilidad pública independiente |
| `web_available_quantity` | integer nullable | Señal pública simple; conserva `stockQuantity` sin crear un sistema de inventario |
| `created_at`, `updated_at` | UTC timestamp | Convertir desde `America/Caracas` |

### `product_variants`

| Campo | Tipo conceptual | Regla |
|---|---|---|
| `id` | UUIDv7 | PK nueva |
| `product_id` | UUID FK | Requerido |
| `sort_order` | integer | Conserva `Orden` del XLSX |
| `name` | text | Conserva el valor legacy “Tamaño” sin reinterpretarlo |
| `price_minor_usd` | integer exacto | Precio de venta cuando se selecciona la variante |
| `measurements_text` | text nullable | No dividir automáticamente en ancho/alto/profundidad |
| `acrylic_thickness_mm` | número en mm, hasta tres decimales, nullable | La UI/contrato expresan mm; Turso conserva el valor exacto en `acrylic_thickness_micrometers` (0,27 cm -> 2,7 mm -> 2700 µm) |
| `acrylic_thickness_micrometers` | integer exacto nullable | Representación canónica server-side; `acrylic_thickness_mm` histórico solo se rellena para milímetros enteros |
| `acrylic_color` | text nullable | Actualmente solo `Transparente`, pero no convertir aún en enum cerrado |
| `is_active` | boolean | Permite retirar una variante sin borrar históricos |

Restricciones sugeridas:

- unique (`product_id`, `sort_order`);
- unique (`product_id`, `name`) solo después de confirmar que no existen nombres repetidos legítimos;
- `price_minor_usd >= 0`; cero es un precio válido para un servicio gratuito.

### `product_images`

| Campo | Tipo conceptual | Regla |
|---|---|---|
| `id` | UUIDv7 | PK nueva |
| `product_id` | UUID FK | Requerido |
| `sort_order` | integer | Orden actual; orden 1 actúa como portada |
| `legacy_source_url` | text nullable | Conservar enlace Supabase aunque deje de funcionar |
| `local_path` | text nullable | Archivo/cache local futuro |
| `remote_url` | text nullable | URL publicada en web después de exportar imágenes |
| `storage_key` | text nullable | Identificador independiente del proveedor |
| `alt_text` | text nullable | No existe en el XLSX; completar posteriormente |
| `publication_status` | enum | Borrador, publicando, publicado o error |

No guardar imágenes como BLOB. No validar ni descartar ahora los enlaces Supabase: los archivos se exportarán en una fase posterior.

### `product_keywords`

| Campo | Tipo conceptual | Regla |
|---|---|---|
| `product_id` | UUID FK | Requerido |
| `sort_order` | integer | Conserva orden actual |
| `value` | text | Conserva mayúsculas y acentos originales |
| `normalized_value` | text | Minúsculas, sin acentos y espacios normalizados para búsqueda |

Restricción sugerida: unique (`product_id`, `normalized_value`). Que una palabra aparezca en productos distintos es correcto.

### `quantity_discounts`

| Campo | Tipo conceptual | Regla |
|---|---|---|
| `id` | UUIDv7 | PK nueva |
| `product_id` | UUID FK | En la exportación el descuento pertenece al producto, no a la variante |
| `sort_order` | integer | Conserva orden actual |
| `minimum_quantity` | integer positivo | Valores observados: 10, 12 y 50 |
| `amount_off_minor_usd` | integer exacto | Valores observados: 0,20; 0,50 y 1,00 USD por unidad |
| `is_active` | boolean | Permite retirar una regla sin borrar históricos |

Restricción sugerida: unique (`product_id`, `minimum_quantity`). Solo se aplica el nivel más alto alcanzado y nunca se acumulan niveles.

## Reglas de precio

- `products.base_price_minor_usd` se conserva como precio explícito/fallback del producto.
- Si el usuario selecciona una variante, `product_variants.price_minor_usd` es el precio predefinido aplicable.
- Si el precio aplicable es cero, la UI muestra `Gratis`; no muestra `$0`, vacío ni “sin precio”.
- El importe persistido permanece como entero cero; `null` significa que falta el precio y no es equivalente a gratis.
- La tarjeta de producto conserva el precio base. No calcular automáticamente “Desde” usando el mínimo de variantes porque un producto puede combinar servicios gratuitos y variantes pagas.
- Pedido y cotización siempre guardan snapshot del precio aplicado; cambios posteriores no alteran históricos.

## Datos legacy que no deben convertirse en reglas nuevas

### `Stock`

- Distribución: 34 productos tienen `0`; `porta-tarjetas` tiene `1`; `hablador-t` tiene `3`.
- La web actual confirma la semántica: `0` se presenta como `Por encargo`; un valor positivo se comunica como unidades disponibles.
- La V1 no gestiona inventario, movimientos, kardex ni materia prima.
- Importar como `web_available_quantity` o nombre equivalente, separado de `is_active` e `is_web_visible`.
- No decrementar automáticamente por pedidos ni convertirlo en fuente contable de existencias sin una decisión futura explícita.

### JSON original

- `Palabras clave JSON`, `Imágenes JSON`, `Tamaños JSON` y `Ofertas JSON` sirven para auditoría de migración.
- No duplicarlos dentro de las tablas operativas normalizadas.
- Conservar el XLSX inmutable y, si se necesita trazabilidad adicional, usar staging de importación con payload y checksum.

### Campos de descuentos legacy

- `Umbral legado` aparece en 5 productos y duplica parcialmente las ofertas normalizadas.
- `Descuento % legado` está vacío en los 36 productos.
- La importación usa la hoja `Ofertas`; no crea descuentos porcentuales.

## Calidad y excepciones que debe revisar la migración

- 21 productos tienen exactamente `Descripcion en construccion`; deben importarse sin inventar texto y quedar marcados para revisión editorial.
- Dos productos no tienen variantes: `escalera` (ID 29) y `juego-de-bases` (ID 30). Usan el precio base.
- 14 productos tienen una variante y 20 tienen varias; el máximo observado es 11.
- Solo 21 de 99 variantes incluyen medidas separadas.
- Solo 35 incluyen grosor: 18 de 2 mm y 17 de 3 mm.
- Solo 16 incluyen color, todos `Transparente`.
- `reparacion-cubos` contiene la variante gratuita `Pega` con precio 0 USD; es un dato válido confirmado por el dueño.
- El precio base difiere de la primera variante en:
  - ID 6 `hablador-pared-atornillado`: base 4 USD; primera variante 3 USD.
  - ID 24 `reparacion-cubos`: base 10 USD; primera variante `Pega` 0 USD.
  - ID 31 `carteleras-14`: base 80 USD; primera variante `6 Bolsillos` 70 USD.
- Los tiempos de entrega usan nueve redacciones distintas (`dias`, `días`, `días hábiles`, rangos y aproximaciones); conservar texto original durante staging y normalizar con revisión.
- 21 productos no tienen palabras clave. Esto no bloquea la importación.
- Las imágenes observadas son 34 PNG, 18 JPG y 7 WEBP; todos los productos tienen al menos una y ninguno supera cinco.

## Orden de importación

1. Validar checksum y conteos del XLSX fuente.
2. Importar `categories` y crear mapa `legacy_id -> UUID`.
3. Importar `products` usando el mapa de categorías.
4. Importar `product_variants` conservando orden y JSON solo como evidencia de staging.
5. Importar `product_images` conservando URL legacy y orden, aunque el enlace no funcione.
6. Importar `product_keywords` con valor original y normalizado.
7. Importar `quantity_discounts` desde la hoja `Ofertas`.
8. Comparar conteos 7 / 36 / 99 / 59 / 76 / 8 y ejecutar checks de relaciones.
9. Emitir reporte de excepciones; no corregir silenciosamente precios, descripciones, stock o tiempos.

## Criterios de aceptación de la futura migración

- No se pierde ningún producto, variante, imagen, keyword u oferta.
- Se conservan IDs legacy solo para trazabilidad; las nuevas relaciones usan UUID.
- Se conserva el orden de variantes, imágenes, keywords y ofertas.
- Los importes se almacenan de forma exacta y no como float.
- Ningún valor `Stock` activa inventario.
- Los enlaces rotos de imágenes no bloquean la importación.
- Las tres diferencias base/primera variante quedan en un reporte explícito. La variante gratuita se conserva como cero y se presenta como `Gratis`.
- Los JSON originales no se convierten en una segunda fuente operativa.

## Decisiones todavía pendientes

- Revisar solo las diferencias no confirmadas de `hablador-pared-atornillado` y `carteleras-14`; `Pega` gratuita ya está confirmada.
- Defaults de `is_active` e `is_web_visible` al importar.
- Normalización aprobada para cada frase de tiempo de entrega.
- Exportación física de imágenes y proveedor remoto definitivo.
- Confirmar contra el código actual si keywords participan en búsqueda pública, SEO o ambos.

## Correspondencia con el repositorio web actual

| Rama activa web | Modelo administrativo objetivo | Tratamiento |
|---|---|---|
| `products.id` serial | `products.legacy_id` + UUIDv7 nuevo | conservar trazabilidad |
| `products.categoryId` | `products.category_id` | remapear a UUID de categoría |
| `products.sizes` JSON | `product_variants` | expandir conservando orden y campos |
| `products.images` array | `product_images` | una fila por URL y orden |
| `products.keywords` array | `product_keywords` | una fila por valor normalizado |
| `products.stockQuantity` | `web_available_quantity` | señal pública, no inventario |
| `discountTiers.amountOffUsd` | `quantity_discounts.amount_off_minor_usd` | decimal USD a unidades menores exactas |
| `discountPercent` legacy | staging/auditoría | no crear descuento porcentual V1 |

El detalle de la auditoría está en `docs/spikes/current-publiex-audit.md`.
