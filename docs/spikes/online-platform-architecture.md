# Spike de plataforma online — Cloudflare + Turso + R2

> Fecha: 2026-08-13  
> Estado: evidencia histórica; la propuesta central fue aprobada e implementada
> parcialmente. El estado vigente está en `../../ROADMAP.md` y la decisión en
> `../decisions/0002-online-cloudflare-turso-r2.md`. La frase histórica "una
> sola aplicación desplegable" se refiere al administrativo; la topología final
> de web pública + administrativo fue sustituida por
> `../decisions/0011-separated-public-admin-deployments.md`.
> Alcance: administrativo nuevo. La web pública, Supabase y Vercel actuales no se
> modifican.  
> Autoridad: desarrolla `SPECS.md`, `ROADMAP.md` y ADR-0002; no los reemplaza.

## 1. Resultado ejecutivo

La propuesta inicial recomendaba una sola aplicación desplegable para el
administrativo en Cloudflare Workers:

```text
React/Vite SPA (Workers Static Assets)
                 |
                 | mismo origen, /api/v1/*
                 v
Cloudflare Worker
  |-- Cloudflare Access OTP + validación JWT
  |-- contratos/validación/autorización/idempotencia/auditoría
  |-- @tursodatabase/serverless
  |-- binding R2
  |
  +--> Turso Cloud: datos operativos
  +--> R2: imágenes, banners y documentos
```

La recomendación evita CORS entre frontend/API, no introduce un servidor Node,
no entrega tokens Turso/R2 al navegador y permite desplegar el SPA y la API como
una unidad reproducible. Los assets estáticos pueden servirse sin ejecutar el
Worker; solo `/api/*` debe invocarlo primero.

No se recomienda Cloudflare Pages para este administrativo: Workers Static Assets
ya soporta SPA + Worker/API, reduce recursos y configuración duplicados y mantiene
el despliegue transferible entre cuentas. Pages sigue siendo viable, pero no aporta
una ventaja suficiente para esta aplicación interna.

## 2. Decisiones propuestas

| Área | Recomendación | Alternativa | Motivo |
|---|---|---|---|
| Hosting admin | Workers Static Assets | Pages + Worker separado | mismo origen, un deploy, menor CORS/configuración |
| API | Worker bajo `/api/v1` | Pages Functions | una frontera server-side explícita |
| Base | Turso Cloud remoto | D1 | decisión previa del dueño y portabilidad SQLite/libSQL |
| Driver | `@tursodatabase/serverless` | `@libsql/client` | recomendado por Turso para edge/remoto; solo `fetch` |
| Auth V1 | Cloudflare Access + OTP por correo | login/contraseña propio | un administrador, MFA externo posible, menos secretos y código crítico |
| Autorización | allowlist de email/subject + rol en Turso | solo policy Access | defensa en profundidad y auditoría de identidad interna |
| Archivos | binding R2 desde Worker | URL S3 prefirmada | archivos pequeños y control transaccional sencillo en V1 |
| Lectura pública futura | Worker con DTO allowlist | bucket/base directos | nunca exponer datos privados o credenciales |
| Observabilidad | Workers Logs sin PII | Logpush externo | suficiente para V1; menor coste/operación |
| Analítica web | Cloudflare Web Analytics | PostHog/Vercel | visitas y rendimiento sin acoplar negocio |
| Eventos negocio | tabla Turso | Analytics Engine | consultas coherentes con pedidos/campañas V1 |

### Decisiones que requieren aprobación antes de código

1. Workers Static Assets como runtime final del administrativo.
2. Cloudflare Access con OTP como login V1, aceptando su pantalla de acceso.
3. Driver `@tursodatabase/serverless` sin ORM para el primer corte.
4. Carga R2 mediada por Worker para V1; evaluar prefirmada solo si el tamaño o
   frecuencia lo justifican.
5. Mantener los dos repositorios coordinados durante la migración.

## 3. Evidencia y límites actuales

- Workers Static Assets soporta SPA, binding `ASSETS` y rutas selectivas
  `run_worker_first`; los assets estáticos no necesitan invocar el Worker.
- Wrangler trata cada environment como un Worker separado; variables, bindings y
  secretos no se heredan automáticamente.
- Los secretos deben usar Wrangler/Secrets Store, nunca `vars` ni Git.
- El plan Workers Free incluye actualmente 100.000 invocaciones diarias y 10 ms
  de CPU por invocación; los assets estáticos son gratuitos y no cuentan como
  invocaciones. Debe medirse el acceso Turso antes de asumir que 10 ms basta.
- R2 tiene consistencia fuerte para escrituras y borrados mediante binding.
- Las URL prefirmadas R2 funcionan como bearer tokens, usan el dominio S3 y no un
  dominio personalizado; `POST` multipart HTML no está soportado.
- Turso recomienda `@tursodatabase/serverless` para Cloudflare Workers y acceso
  remoto. Usa `fetch` y no requiere dependencias nativas.
- Turso permite tokens por base, permisos y expiración. El Worker debe usar un
  token limitado a una base; migraciones usan otro token fuera del runtime.
- PITR restaura creando otra base y exige cambiar URL/token. En el plan gratuito,
  la ventana publicada actualmente es de 24 horas; se mantiene además un export
  propio antes de migraciones.
- Los límites y precios pueden cambiar: comprobarlos otra vez antes de producción.

## 4. Estructura recomendada

No mover todavía la web pública ni borrar el scaffold histórico.

```text
App_Administracion_Publiex/
  apps/
    admin-ui/                 # React/Vite y composición visual
    api-worker/               # Worker, rutas y adaptadores Cloudflare/Turso/R2
  packages/
    domain/                   # dinero, estados, cálculos y casos de uso puros TS
    api-contract/             # DTO, errores y schemas compartidos
    ui/                       # primitives/patrones sin negocio
  migrations/
    turso/                    # SQL versionado, append-only
  scripts/
    migration/                # export/import/comparación; nunca runtime
  docs/
```

### Dependencias permitidas

```text
admin-ui ------> api-contract, ui
api-worker ----> domain, api-contract
api-worker ----> adaptadores Turso/R2/Access
domain --------> ninguna infraestructura
```

`apps/api-worker` no importa componentes React. `admin-ui` no importa driver de
Turso, SDK S3/R2 ni secretos. `packages/domain` no conoce Cloudflare.

## 5. Inventario de reutilización

### Administrativo actual

Reutilizable con revisión:

- shell React/Vite, rutas visuales y responsive;
- tokens CSS, logo y Plus Jakarta Sans;
- primitives de `packages/ui`;
- pantallas y flujos como prototipo de interacción;
- utilidades de moneda de UI únicamente para presentación.

No reutilizable como fuente de verdad:

- archivos `*-data.ts`: son fixtures;
- mutaciones mediante `useState`: no persisten ni manejan concurrencia;
- `SettingsPage` con LAN/sync;
- `SyncIndicator`: debe convertirse a estado de servicio/publicación;
- contratos que dicen `publiex-admin-local`;
- dependencias y configuración Tauri;
- cálculos de negocio dentro de componentes.

El crate Rust de dinero demuestra el uso correcto de enteros, pero no se importa
al runtime web. Sus tests/reglas deben portarse a `packages/domain` TypeScript.

### Web pública actual

Reutilizable como referencia o adaptación controlada:

- OpenAPI, Zod y cliente generado;
- reglas/validaciones de imágenes y keywords;
- componentes de producto, carrito, moneda, banners y métodos de pago;
- lógica de descuentos y pruebas;
- flujos existentes de auth, uploads y analítica como evidencia;
- generador `BudgetPdf` sujeto a comparación con el PDF real;
- scripts de importación como referencia de transformaciones.

No portar directamente:

- Express/Node como runtime;
- Drizzle/PostgreSQL y arrays/JSON legacy;
- almacenamiento local de uploads;
- cliente/configuración Supabase;
- integración Vercel Analytics;
- panel `/admin` como administración final;
- esquema `products.sizes` en lugar de `product_variants`.

## 6. Contrato Worker/API

### Convenciones

- prefijo `/api/v1`;
- JSON UTF-8 salvo archivos;
- `request_id` en respuesta y log;
- mutaciones aceptan `Idempotency-Key`;
- entidades mutables aceptan `expected_revision`;
- fechas ISO-8601 UTC; presentación en `America/Caracas`;
- dinero como enteros en unidades menores y código de moneda;
- errores no filtran SQL, stack, token, key R2 o PII.

Respuesta de error:

```json
{
  "error": {
    "code": "REVISION_CONFLICT",
    "message": "El registro cambió. Actualiza e inténtalo nuevamente.",
    "request_id": "uuid"
  }
}
```

### Rutas iniciales

| Método | Ruta | Acceso | Uso |
|---|---|---|---|
| GET | `/api/v1/health` | pública técnica, sin datos | estado Worker |
| GET | `/api/v1/session` | Access | identidad y rol |
| GET | `/api/v1/control` | admin | smoke de ruta privada |
| GET | `/api/v1/catalog/categories` | público futuro | categorías visibles |
| GET | `/api/v1/catalog/products` | público futuro | productos publicados |
| GET | `/api/v1/catalog/products/:slug` | público futuro | detalle publicado |
| GET | `/api/v1/catalog/exchange-rate` | público futuro | tasa vigente |

Las rutas públicas de catálogo no se conectan a la web actual hasta el cutover.

### Recursos posteriores

```text
/customers
/products
/categories
/quotes
/orders
/payments
/documents
/banners
/campaigns
/reports
/settings
/media
/audit
```

Los cambios de estado usan comandos explícitos, por ejemplo
`POST /orders/:id/mark-done`, y no un `PATCH` genérico de estado.

## 7. Autenticación y seguridad

### Recomendación V1: Cloudflare Access OTP

El administrativo completo se protege con una aplicación Access deny-by-default
y una allowlist de uno o pocos correos. Access emite `CF_Authorization`; el Worker
también valida firma, issuer, audience, expiración y tipo usando
`Cf-Access-Jwt-Assertion`.

Ventajas:

- no hay contraseña ni recuperación propia en Publiex;
- el código no almacena hashes, intentos ni tokens de sesión propios;
- revocación centralizada por política/correo;
- protege previews si se configura sobre el Worker;
- OTP sirve sin integrar inicialmente Google/Microsoft.

Costes/tradeoffs:

- la pantalla de login es de Cloudflare, no la diseñada actualmente;
- requiere recrear Access y su `AUD` en la cuenta empresarial;
- el Worker debe seguir validando JWT; confiar solo en un header es inseguro;
- para una futura app pública con clientes se necesitará otra estrategia.

Turso conserva `users`/`roles` mínimos para autorización y auditoría interna:

```text
users(id, access_subject, email_normalized, display_name, is_active,
      created_at, updated_at)
roles(id, code, name)
user_roles(user_id, role_id)
```

V1 crea únicamente el rol `owner_admin`. La identidad Access debe coincidir con
un usuario activo; estar autenticado no concede por sí solo autorización interna.

### Controles obligatorios

- mismo origen para evitar CORS administrativo;
- validar `Origin` en mutaciones y rechazar orígenes inesperados;
- solo métodos/content-types permitidos;
- CSP, HSTS, `nosniff`, `Referrer-Policy` y `frame-ancestors`;
- rate limiting para mutaciones sensibles y uploads;
- validación de tamaño/esquema antes de Turso/R2;
- logs con IDs, no cuerpos completos ni datos personales;
- token Turso runtime sin permiso de esquema;
- token de migración separado, efímero y nunca disponible al Worker;
- bucket R2 privado para documentos; decisión separada para catálogo público;
- auditoría append-only para cambios administrativos;
- idempotencia para pagos, documentos, importaciones y comandos repetibles.

## 8. Esquema Turso completo propuesto

### Convenciones SQL

- IDs UUIDv7 `TEXT PRIMARY KEY`;
- timestamps UTC `TEXT NOT NULL`;
- booleanos `INTEGER NOT NULL CHECK(value IN (0,1))`;
- dinero `INTEGER NOT NULL` en unidades menores;
- `revision INTEGER NOT NULL DEFAULT 1` en agregados mutables;
- `deleted_at TEXT NULL` para archivo lógico;
- FKs activas y columnas FK indexadas;
- `legacy_id`/`legacy_source` solo para trazabilidad de migración;
- ninguna credencial, Base64 o BLOB grande.

### Tablas por módulo

#### Identidad, empresa y configuración

- `users`, `roles`, `user_roles`;
- `company_profile`;
- `app_settings`, `document_settings`, `reminder_settings`, `website_settings`;
- `document_sequences`;
- `exchange_rates`;
- `payment_methods`, `banks`.

#### Clientes

- `customers`;
- `customer_notes`;
- `customer_events`.

#### Catálogo

- `categories`;
- `products`;
- `product_variants`;
- `product_keywords`;
- `quantity_discounts`;
- `media_objects`;
- `product_media`.

#### Cotizaciones y pedidos

- `quotes`, `quote_items`, `quote_attachments`, `quote_events`;
- `orders`, `order_items`, `order_events`;
- `documents`, `document_files`.

Cada item comercial guarda snapshot de nombre, categoría, variante,
especificaciones, precio, descuento, impuesto y total. No depende del catálogo
después de emitirse.

#### Pagos

- `payments`;
- `payment_allocations` si un pago puede aplicarse a más de un documento;
- `receipts`.

Pagos se corrigen por anulación/reemplazo, no editando el histórico en silencio.

#### Web, marketing y analítica

- `banners`, `banner_media`;
- `email_templates`, `marketing_campaigns`, `campaign_recipients`;
- `email_outbox` solo cuando el proveedor esté elegido;
- `business_events`;
- `publication_jobs` solo si una publicación real necesita cola durable.

#### Infraestructura y control

- `idempotency_keys`;
- `audit_log`;
- `schema_migrations`;
- `backup_history`;
- `migration_runs`, `migration_issues`.

### Índices mínimos

- slugs únicos de categorías/productos activos;
- documento/teléfono/email normalizados de cliente;
- estado + fecha en cotizaciones/pedidos/campañas;
- `customer_id`, `product_id`, `order_id`, `quote_id` y FKs equivalentes;
- `media_objects.r2_key` único;
- `(product_id, sort_order)` y `(banner_id, sort_order)` únicos;
- `idempotency_keys(scope, key)` único;
- auditoría por `(entity_type, entity_id, occurred_at)`;
- eventos comerciales por `(event_type, occurred_at)` y `campaign_id`.

### Concurrencia e idempotencia

Las actualizaciones usan:

```sql
UPDATE entity
SET ..., revision = revision + 1, updated_at = ?
WHERE id = ? AND revision = ?;
```

Cero filas afectadas produce `409 REVISION_CONFLICT`. Una idempotency key guarda
scope, actor, hash del request, status y resultado mínimo; repetir la misma key con
otro hash devuelve conflicto.

## 9. Modelo R2

### Buckets separados

```text
publiex-admin-staging-private
publiex-admin-production-private
```

El nombre real puede variar por cuenta. Para el catálogo público se decide más
adelante si usar un bucket público separado o servir objetos mediante Worker.

### Keys

```text
products/{product_id}/{media_id}/{original_name_sanitized}
banners/{banner_id}/{media_id}/{original_name_sanitized}
documents/{document_type}/{document_id}/{file_id}.pdf
imports/{migration_run_id}/manifest.json
```

Nunca derivar autorización del nombre del archivo. `media_objects` contiene:

```text
id, r2_key, bucket_scope, mime_type, size_bytes, width, height,
checksum_sha256, original_filename, status, created_by, created_at, deleted_at
```

Las relaciones contienen `sort_order`, `is_cover` y alt text. La portada se cambia
transaccionalmente en Turso; el objeto físico no se renombra.

### Flujo de carga V1

1. navegador envía archivo al Worker autenticado;
2. Worker valida actor, tipo y tamaño;
3. genera IDs/key no controlados por el cliente;
4. calcula/verifica SHA-256 y escribe R2;
5. inserta metadata/relación en Turso;
6. si Turso falla, intenta borrar el objeto y registra issue de compensación;
7. responde únicamente cuando metadata y objeto son coherentes.

Para los límites actuales de 5 MiB y máximo 10 imágenes del sistema legado, la
carga mediada es suficiente para el primer corte. Si luego se usan archivos
grandes, se cambia a PUT prefirmado con `complete` server-side y expiración corta.

### Eliminación

Primero se marca `deleted_at`/estado en Turso y se quita de relaciones activas.
Una limpieza posterior elimina R2 y audita el resultado. No borrar primero el
objeto si todavía existe una referencia comercial/documental.

## 10. Entornos y configuración reproducible

### Staging personal

```text
Worker: publiex-admin-staging
Turso: publiex-admin-staging
R2: publiex-admin-staging-private
URL: workers.dev temporal
Datos: ficticios o sanitizados
Deploy: Wrangler manual tras aprobación
```

### Producción empresarial

```text
Worker: publiex-admin-production
Turso: publiex-admin-production en organización empresarial
R2: publiex-admin-production-private
URL: subdominio empresarial
Datos: reales
Deploy: integración Git/Workers Builds tras aprobación
```

El repositorio versiona nombres lógicos, migraciones y configuración sin
`account_id` personal. Cada cuenta crea bindings y secretos propios.

Secretos mínimos:

```text
TURSO_DATABASE_URL
TURSO_AUTH_TOKEN
ACCESS_TEAM_DOMAIN
ACCESS_AUD
```

R2 se consume por binding, sin access key dentro del Worker. `.dev.vars*` y
`.env*` permanecen ignorados. `wrangler types` genera el tipo `Env` desde la
configuración; no se mantiene manualmente.

## 11. Observabilidad y privacidad

Log estructurado mínimo:

```text
request_id, route, method, status, duration_ms, actor_id_hash,
entity_type, operation, error_code, environment
```

No registrar nombres, teléfonos, emails completos, direcciones, tokens, cookies,
SQL con valores, cuerpos de pagos ni URLs prefirmadas.

- Workers Logs: fallos, latencia y volumen técnico.
- Web Analytics: navegación/rendimiento, cuando exista el sitio nuevo.
- Turso `business_events`: conversiones que deben cruzarse con campañas/pedidos.
- `audit_log`: quién cambió qué entidad y cuándo; no es analítica.

## 12. Backups y restauración

### Turso

- PITR para recuperación rápida dentro de la ventana del plan;
- export lógico/archivo antes de cada migración y cutover;
- restaurar siempre a otra base;
- ejecutar schema checks, conteos, FKs y consultas de control;
- cambiar URL/token de forma reversible;
- no eliminar la base anterior durante la ventana de validación.

### R2

- manifest con key, bytes, MIME, entidad y SHA-256;
- copia cruzada de cuenta mediante herramienta S3/rclone;
- comparación de conteos, suma de bytes y checksums;
- muestreo descargado/decodificado;
- Turso y R2 se restauran como una pareja lógica, no como un único backup.

## 13. Migración Supabase → Turso/R2

La web actual no participa en el ensayo y no cambia sus conexiones.

### Ensayo staging

1. congelar un snapshot de lectura con fecha/cursor;
2. exportar tablas y manifest de Storage;
3. normalizar PostgreSQL/JSON/arrays a tablas Turso;
4. conservar IDs legacy y mapa `legacy -> UUIDv7`;
5. importar en orden de dependencias;
6. copiar objetos a R2 staging;
7. comparar conteos, relaciones, importes, bytes y SHA-256;
8. registrar excepciones en `migration_issues` y reporte Markdown;
9. ejecutar smoke del administrativo nuevo con datos sanitizados;
10. destruir/recrear staging para probar reproducibilidad.

### Cutover futuro

1. aprobación explícita y ventana de mantenimiento;
2. backup final de Supabase/Storage;
3. import incremental/final a producción empresarial;
4. verificación automática y manual;
5. cambio de dominio/conexión solo al superar gates;
6. período de rollback con web/Supabase intactos y sin escrituras divergentes;
7. retiro de lo anterior mediante aprobación separada.

## 14. Coste inicial esperado

Es viable comenzar en niveles gratuitos para staging y uso pequeño:

- Workers Free: assets estáticos sin coste por request dinámico y hasta el límite
  vigente de invocaciones/CPU;
- Turso Free: capacidad muy superior al catálogo actual según su pricing vigente;
- R2: debe verificarse el nivel gratuito y operaciones en la cuenta antes de crear
  buckets; no se fijan cifras en este contrato porque cambian;
- Cloudflare Access/Zero Trust: verificar términos de la cuenta antes de producción.

Configurar alertas y revisar consumo real. Si el Worker supera CPU gratuita, el
primer escalón Workers Paid publicado actualmente tiene mínimo de USD 5/mes. No
activar un plan pago ni recurso facturable sin aprobación.

## 15. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| latencia Worker → Turso | medir desde staging, índices, evitar N+1, consultas compactas |
| CPU Free de 10 ms | mantener Worker fino; no procesar imágenes/PDF pesado en request |
| Access recreado en producción | configuración documentada, allowlist y AUD por cuenta |
| doble escritura R2/Turso | compensación, estados y reconciliación por manifest |
| pérdida de red | no confirmar; idempotency key y reintento explícito |
| exposición de PII en logs | logger allowlist y tests de redacción |
| esquema demasiado amplio | migraciones por cortes verticales; tablas solo al necesitarse |
| dependencia de proveedor | contratos puros, SQL compatible y export/restore ensayado |
| divergencia con web actual | no tocarla; comparación y cutover único aprobado |

## 16. Primer corte de implementación propuesto

Este corte requiere aprobación independiente. No crea Turso/R2 ni despliega.

### Cambios exactos

1. Añadir `apps/api-worker` con Worker mínimo y tests locales.
2. Añadir `packages/domain` con `Money`, moneda y tests portados de Rust.
3. Actualizar `packages/api-contract`:
   - `service: "publiex-admin"`;
   - `GET /api/v1/health`;
   - DTO de sesión/control y error estándar.
4. Configurar Workers Static Assets solo para desarrollo local, sin `account_id`,
   rutas ni secretos reales.
5. Quitar de `admin-ui` las dependencias npm de Tauri, pero conservar
   `src-tauri/` congelado hasta aprobar su limpieza.
6. Cambiar `SyncIndicator` a `ServiceStatusIndicator` con compatibilidad temporal.
7. Conectar el shell React a `/api/v1/health` y mostrar estados loading/error.
8. Añadir tests de contrato, ausencia de secretos en bundle y smoke local.

### Fuera del primer corte

- crear cuentas, Workers, bases o buckets;
- instalar/configurar Access remoto;
- importar datos;
- implementar tablas de negocio;
- modificar `CatalogoPubliex`, Supabase, Vercel, DNS o GitHub;
- borrar crates, SQLite, Tauri o evidencia histórica;
- desplegar staging.

### Verificación

```text
pnpm verify:structure
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
smoke local: SPA -> /api/v1/health
scan del bundle: sin TURSO_AUTH_TOKEN, R2 keys ni secretos
```

### Rollback

El corte añade módulos y ajusta contratos locales, sin datos ni infraestructura.
Rollback consiste en revertir esos archivos; la aplicación prototipo, la web
actual y Supabase no cambian.

## 17. Fuentes verificadas

- [Cloudflare Workers Static Assets — SPA](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)
- [Cloudflare Workers Static Assets — Worker script](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)
- [Wrangler environments](https://developers.cloudflare.com/workers/wrangler/environments/)
- [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/)
- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/)
- [R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- [Cloudflare Access OTP](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/)
- [Cloudflare Access JWT validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)
- [Turso TypeScript SDK](https://docs.turso.tech/sdk/ts/reference)
- [Turso authorization](https://docs.turso.tech/sdk/authorization)
- [Turso point-in-time recovery](https://docs.turso.tech/features/point-in-time-recovery)
- [Turso pricing](https://turso.tech/pricing)
