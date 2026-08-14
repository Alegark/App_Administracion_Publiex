# Inventario de Supabase actual

> **Nota 2026-08-13:** el inventario y el riesgo RLS siguen vigentes. El destino
> aprobado cambió a Turso Cloud como base operativa única y Cloudflare R2 para
> archivos; no implementar el antiguo paso intermedio de SQLite local.

> Fecha: 2026-08-11  
> Alcance: inspección remota de solo lectura del proyecto usado por `CatalogoPubliex`.  
> Estado: esquema, migraciones, privilegios, RLS, policies, funciones, triggers, índices y buckets inventariados. No se modificó Supabase.

## Resumen ejecutivo

El proyecto está `ACTIVE_HEALTHY` y usa PostgreSQL 17.6. La estructura remota coincide con las diez migraciones Drizzle `0000`–`0009` del repositorio web: `drizzle.__drizzle_migrations` contiene diez entradas cuyos timestamps coinciden con `lib/db/drizzle/meta/_journal.json`.

El hallazgo crítico es de seguridad: las ocho tablas de `public` tienen RLS desactivado, no existe ninguna policy y los roles `anon` y `authenticated` conservan `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES` y `TRIGGER`. El advisor de Supabase reporta ocho errores `rls_disabled_in_public`. Esto expone también tablas privadas como `users`, `sessions` y `login_attempts` mediante la Data API.

No se aplicó el SQL sugerido automáticamente. Habilitar RLS sin policies bloquearía los accesos actuales y puede romper la web. El objetivo aprobado es migrar Supabase → SQLite → Turso; este hallazgo se conserva como riesgo transitorio y no autoriza hardening ni cambios de infraestructura.

## Tablas y conteos observados

| Tabla | Filas | Propósito actual | RLS |
| --- | ---: | --- | --- |
| `products` | 36 | catálogo, variantes JSON, keywords, precio y disponibilidad | desactivado |
| `categories` | 7 | taxonomía del catálogo | desactivado |
| `banners` | 1 | orden y referencia a imagen promocional | desactivado |
| `exchange_rate` | 1 | tasa USD/Bs vigente | desactivado |
| `analytics_events` | 23 | eventos comerciales anónimos | desactivado |
| `users` | 1 | credencial administrativa propia de la API | desactivado |
| `sessions` | 2 | sesiones administrativas hasheadas | desactivado |
| `login_attempts` | 0 | rate limiting de login | desactivado |

Los conteos son evidencia de control, no una exportación de datos. No se leyeron ni copiaron filas de clientes o credenciales.

## Relaciones y representación legacy

- `products.category_id -> categories.id`.
- `banners.product_id -> products.id`, con borrado `SET NULL`.
- `analytics_events.product_id -> products.id`, con borrado `SET NULL`.
- `sessions.user_id -> users.id`.
- `products.sizes` es `jsonb`; debe convertirse mediante adaptador a `product_variants`, no heredarse como nombre de dominio.
- `products.images` y `products.keywords` son arrays PostgreSQL.
- `products.stock_quantity` mantiene la señal simple de disponibilidad; cero significa por encargo.
- `products.base_price` y los precios de variantes aceptan cero; cero se presenta como `Gratis` y no equivale a ausencia.

## Migraciones, funciones y triggers

- Supabase Management no registra migraciones propias para el proyecto.
- Drizzle sí registra diez migraciones aplicadas en `drizzle.__drizzle_migrations`.
- Los diez timestamps remotos coinciden con el journal local `0000`–`0009`.
- No existen funciones definidas en el esquema `public`.
- No existen triggers definidos sobre tablas de `public`.
- El esquema no contiene policies en `public` ni policies personalizadas de Storage.

Consecuencia: el repositorio Drizzle es la evidencia de migración vigente, pero antes de cualquier cambio debe generarse una migración nueva; no usar `db:push` contra producción.

## Storage

| Bucket | Público | Límite | MIME permitidos | Objetos |
| --- | --- | ---: | --- | ---: |
| `products` | sí | 5 MiB | AVIF, GIF, JPEG, PNG, WebP | 59 |
| `banners` | sí | 5 MiB | AVIF, GIF, JPEG, PNG, WebP | 1 |

La API crea uploads firmados y elimina objetos usando `SUPABASE_SERVICE_ROLE_KEY` solo en servidor. Los paths esperados son `catalog-products/<uuid>.<ext>` y `catalog-banners/<uuid>.<ext>`; la web consume URL públicas. En desarrollo existe fallback a disco local.

No hay policies de `storage.objects`. Los buckets públicos explican la lectura pública, mientras que las escrituras actuales dependen del service role de la API. La clave de service role no debe pasar al navegador ni copiarse al proyecto administrativo.

## Índices y advisors

El advisor de rendimiento detectó foreign keys sin índice de cobertura:

- `analytics_events.product_id`;
- `products.category_id`;
- `sessions.user_id`.

También marcó `analytics_events_type_occurred_at_idx` como no usado. No debe eliminarse solo por esa señal: la tabla tiene poco tráfico y el historial de estadísticas puede ser insuficiente. Primero se revisarán consultas y `EXPLAIN`.

## Tratamiento durante la migración

- Mantener Supabase sin modificaciones mientras se produce el mapa de migración y el dueño revisa el primer corte.
- Extraer únicamente esquema, conteos, relaciones y datos necesarios mediante procedimientos controlados y reversibles.
- Diseñar SQLite como fuente operativa local y Turso como subconjunto público para la web.
- Conservar Supabase como rollback hasta validar conteos, integridad, imágenes, tasa, variantes, `Gratis`, disponibilidad y analítica.
- Si el período de convivencia exige mitigar RLS antes del cutover, presentar una propuesta separada al dueño con impacto, alternativas y rollback; no ejecutarla sin aprobación explícita.

## Evidencia reproducible

- Rama web: `agent/publish-catalog-updates`, commit baseline `9f8f229`.
- El 2026-08-11, después de `git fetch --prune origin`, `HEAD...origin/agent/publish-catalog-updates` devolvió `0 0`.
- Copia coordinada: `D:\Programacion y Proyectos\Programacion IA\CatalogoPubliex\PrototipoCatalogo`.
- GitHub CLI fue reautenticado y verificado como `Alegark` el 2026-08-11; no se realizó push ni PR.
- Referencia de seguridad: <https://supabase.com/docs/guides/database/postgres/row-level-security>
- Remediación del linter: <https://supabase.com/docs/guides/database/database-linter?lint=0013_rls_disabled_in_public>
