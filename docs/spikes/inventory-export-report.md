# Reporte del primer snapshot de migración

> **Estado:** snapshot/evidencia reversible. La base SQLite generada no será la
> base operativa V1; puede usarse solo como artefacto de comparación durante el
> nuevo ensayo Supabase → Turso/R2.

> Fecha de captura: 2026-08-13 18:27:49 UTC  
> Origen: Supabase `sbzplbitecivphevxdkc`  
> Modalidad: copia lógica de solo lectura. La web y Supabase no fueron modificados.

## Alcance copiado

- `categories`
- `products`, incluyendo JSON de variantes y descuentos, arrays de imágenes y keywords
- `banners`
- `exchange_rate`
- metadata de objetos de los buckets `products` y `banners`

Quedaron expresamente excluidos usuarios, hashes, sesiones, intentos de login, eventos analíticos y binarios de Storage.

La copia local está en `migration-staging/snapshot-2026-08-13/` y está ignorada por Git. No es todavía la base SQLite operativa.

## Resultado de validación

| Entidad | Referencia XLSX/auditoría | Snapshot Supabase actual | Resultado |
| --- | ---: | ---: | --- |
| Categorías | 7 | 7 | coincide |
| Productos | 36 | 36 | coincide |
| Variantes | 99 | 98 | deriva: -1 |
| Imágenes referenciadas | 59 | 77 | deriva: +18 |
| Keywords | 76 | 155 | deriva: +79 |
| Descuentos por cantidad | 8 | 8 | coincide |
| Banners | 1 | 1 | coincide |
| Tasa vigente | 1 | 1 | coincide |
| Objetos Storage de productos | 59 | 77 | deriva: +18 |
| Objetos Storage de banners | 1 | 1 | coincide |

El validador terminó con cero fallos:

- todas las relaciones producto-categoría son válidas;
- el banner no tiene referencia huérfana;
- no hay slugs de producto duplicados;
- los precios base conservan precisión decimal de dos posiciones;
- los precios de variantes son numéricos y no negativos; cero continúa siendo válido;
- las 77 URLs de producto tienen un objeto correspondiente en Storage;
- los conteos calculados desde el snapshot coinciden con el manifiesto de origen.

## Deriva respecto del XLSX

La referencia XLSX fue capturada antes de modificaciones posteriores del catálogo. Supabase contiene productos actualizados hasta el 12 de agosto de 2026, por lo que el snapshot actual se conserva como evidencia primaria y no se reemplaza silenciosamente con el XLSX.

Antes de importar a SQLite se debe generar una comparación detallada para identificar:

1. qué variante fue retirada o modificada;
2. qué 18 imágenes fueron agregadas;
3. qué keywords fueron agregadas o normalizadas;
4. si alguna modificación debe aprobarse como dato vigente o marcarse como excepción editorial.

## Seguridad observada

Las ocho tablas `public` continúan con RLS desactivado. No se aplicó ninguna corrección porque habilitar RLS sin las policies correctas puede romper la web actual. Supabase se conserva intacto como origen y rollback mientras se construye el nuevo sistema.

Referencia: https://supabase.com/docs/guides/database/postgres/row-level-security

## Próximo corte propuesto

Crear el esquema SQLite local normalizado y un importador que consuma este snapshot:

- UUID nuevos con `legacy_id` para trazabilidad;
- `products.sizes` a `product_variants`;
- arrays de imágenes y keywords a tablas hijas ordenadas;
- precios en unidades menores exactas;
- `Stock` como señal pública de disponibilidad, no inventario;
- comprobación transaccional de FKs, conteos y excepciones.

## Resultado del Corte 2 local

Con aprobación del dueño se ejecutó el montaje local, sin tocar la web ni crear Turso Cloud:

- SQLite CLI oficial instalado en `D:\Programas\SQLite`;
- Rust instalado en `D:\Programas\Rust`;
- crate embebido `turso` fijado en `0.7.2` para `publiex-db`;
- migración `0001_catalog.sql` creada con tablas normalizadas y constraints;
- snapshot importado transaccionalmente a `migration-staging\publiex-catalog.db`;
- `PRAGMA integrity_check = ok` y cero errores de foreign keys;
- 36 productos conservan `legacy_id` y una imagen de portada (`sort_order = 1`);
- variante `reparacion-cubos / Pega` preservada con precio entero `0`;
- tasa `default` preservada a escala fija 4.

Visual Studio Build Tools y el compilador C++ quedaron instalados en `D:\Programas\Microsoft`. El Windows SDK 10.0.26100, que Microsoft mantiene como componente compartido bajo `C:\Program Files (x86)\Windows Kits`, aporta `kernel32.lib`. Con este entorno, `cargo check -p publiex-db` terminó correctamente.

La primera lectura con Turso reveló que los autoíndices secundarios creados por restricciones `UNIQUE` no eran portables al motor `turso` 0.7.2. La migración se ajustó para usar índices únicos explícitos sin relajar ninguna regla. La base se regeneró desde el snapshot y superó:

- `PRAGMA integrity_check = ok`;
- cero errores de foreign keys;
- apertura real mediante `turso::Builder::new_local`;
- conteos 7/36/98/77/155/8/1/1;
- presencia de una variante con precio exacto cero.

La base compatible ocupa `migration-staging\publiex-catalog.db`. La versión anterior se conservó temporalmente como `migration-staging\publiex-catalog-sqlite-only-backup.db` para rollback local.

No se creó una base Turso Cloud, no se publicó información y Supabase sigue siendo el rollback.
