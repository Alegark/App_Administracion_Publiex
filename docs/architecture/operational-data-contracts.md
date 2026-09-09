# Contratos operativos de datos V1

> **Vigencia parcial (2026-08-13):** conservar de este documento las reglas de
> identidad, dinero, secuencias, snapshots, estados, auditoría, pagos y contratos
> de negocio. ADR-0002 reemplaza sus decisiones de SQLite autoritativa, Tauri,
> LAN, secretos del SO, `sync_outbox`/`sync_state`, API local y backup Drive.
> Ninguna de esas secciones de infraestructura anterior debe implementarse.

> Estado: baseline aprobada para implementación incremental.
> Fecha: 2026-08-13.
> Autoridad: desarrolla `SPECS.md`; no lo reemplaza.
> Alcance de este documento: clientes, documentos comerciales, pedidos, pagos,
> marketing, configuración, seguridad local, auditoría, backups y sync.

## 1. Límites y propietarios

```text
React/Tauri UI
    -> DTOs versionados de packages/api-contract
    -> casos de uso de publiex-core
    -> puertos
    -> publiex-db / security / documents / email / backup / sync
```

- React no calcula totales, saldos, estados de pago, descuentos ni secuencias.
- `publiex-core` es dueño de invariantes y casos de uso.
- `publiex-db` traduce el modelo a SQLite y ejecuta transacciones/migraciones.
- `publiex-security` es dueño de hashes, sesiones y dispositivos autorizados.
- `publiex-documents` renderiza snapshots ya calculados; no recalcula el negocio.
- `publiex-email` y `publiex-sync` consumen colas persistidas y reintentables.
- `packages/api-contract` describe DTOs; no duplica validaciones del core.
- SQLite local es la única fuente operativa autoritativa V1.
- Turso recibe exclusivamente entidades públicas incluidas en una allowlist.

## 2. Convenciones transversales

### 2.1 Identidad y concurrencia

- PK interna: UUIDv7 serializado como texto.
- Número humano: secuencia separada; nunca es PK.
- Timestamps: RFC 3339 UTC con precisión de milisegundos.
- Fecha comercial: columna `business_date` (`YYYY-MM-DD`) cuando corresponda.
- Toda entidad editable importante tiene `revision INTEGER NOT NULL DEFAULT 1`.
- Los comandos de edición reciben `expected_revision`; un valor distinto produce
  `409 revision_conflict` y nunca sobrescribe silenciosamente.
- Campos `created_at`, `updated_at`; `archived_at` donde se permita archivar.

### 2.2 Dinero

Monedas operativas V1:

| Moneda | Código | Escala persistida | Ejemplo |
| --- | --- | ---: | --- |
| Dólar | `USD` | 2 | `$10.50` -> `1050` |
| Bolívar | `VES` | 2 | `100.50 BsF` -> `10050` |
| Tether | `USDT` | 2 | `10.50 USDT` -> `1050` |

- Los importes se guardan como enteros `i64`; nunca `float`/`double`.
- El API serializa unidades menores como string decimal (`"1050"`) para no
  depender de la precisión numérica de JavaScript.
- La tasa Bs/USD usa escala 4: `100.5000` -> `1005000`.
- Redondeo al convertir: `half away from zero`, una sola vez al llegar a la
  unidad menor de la moneda destino.
- La moneda contable de cotizaciones y pedidos V1 es `USD`.
- Un pago puede recibirse en USD, VES o USDT. Guarda:
  - importe entregado y moneda;
  - importe aplicado al pedido en USD;
  - tasa exacta usada cuando exista conversión;
  - fecha y fuente de esa tasa.
- Cero es un importe válido. En precios se presenta `Gratis`; `null` significa
  ausente/no aplicable y nunca se presenta como gratis.

### 2.3 Orden de cálculo documental

Para cada línea:

1. Capturar precio de catálogo/variante o precio personalizado.
2. Aplicar, si el administrador lo indicó, el precio unitario manual.
3. Elegir únicamente el nivel de descuento por cantidad más alto alcanzado.
4. Calcular descuento automático por unidad, limitado para que el neto no sea
   negativo.
5. Aplicar un ajuste manual fijo de línea, también limitado a cero neto.
6. Sumar netos de líneas para obtener `items_subtotal`.
7. Aplicar descuento general fijo al documento, limitado al subtotal.
8. Distribuir el descuento general entre líneas proporcionalmente a su neto.
9. Calcular IVA sobre el neto después de descuentos, solo si está activado.
10. Calcular total documental en USD.
11. Convertir únicamente para presentación/pago y guardar la tasa histórica.

Distribución del descuento general:

- usar cociente proporcional entero;
- asignar residuos con método de mayor resto;
- desempatar por `sort_order` ascendente;
- la suma asignada debe ser exactamente igual al descuento del encabezado;
- líneas gratuitas no reciben descuento.

Cada línea persiste los componentes, no solo el total:

```text
listed_unit_price_minor
applied_unit_price_minor
quantity_discount_per_unit_minor
manual_line_discount_minor
gross_minor
quantity_discount_total_minor
manual_line_discount_total_minor
allocated_general_discount_minor
taxable_minor
tax_minor
line_total_minor
```

### 2.4 Históricos, correcciones y borrado

- Productos/categorías/clientes relacionados se archivan; no se borran.
- Cotizaciones, pedidos, pagos, eventos, documentos, campañas enviadas,
  auditoría y backups no se borran físicamente.
- Un borrador todavía no numerado y sin relaciones puede descartarse.
- Editar un pedido hecho o entregado está permitido con advertencia.
- Cada edición incrementa `revision` y agrega un evento con snapshot mínimo
  `before`/`after`, actor, timestamp y motivo automático del comando.
- Corregir un pago significa anularlo y crear otro; no mutar su importe.
- Cambiar catálogo, tasa, cliente o configuración no altera snapshots previos.

## 3. Clientes

### 3.1 Tablas

#### `customers`

```text
id UUIDv7 PK
type person|company
display_name TEXT NOT NULL
legal_name TEXT NULL
trade_name TEXT NULL
document_type cedula|rif|other|none
document_number TEXT NULL
phone TEXT NULL
whatsapp_phone TEXT NULL
email TEXT NULL
address TEXT NULL
city TEXT NULL
is_active BOOL NOT NULL
revision INTEGER NOT NULL
created_at / updated_at / archived_at
```

Reglas:

- creación rápida: solo `display_name` obligatorio;
- empresa usa `legal_name` cuando se complete; `display_name` puede derivarse de
  `trade_name` o `legal_name`;
- teléfonos se conservan como texto y se añade una versión normalizada para
  búsqueda; no imponer formato internacional durante creación rápida;
- documento normalizado único solo cuando no esté vacío;
- duplicados probables se advierten, no se fusionan automáticamente.

#### `customer_notes`

```text
id, customer_id FK, body, is_important, created_by_user_id,
created_at, updated_at, archived_at
```

Las métricas de la ficha son consultas derivadas, nunca columnas editables:
comprado histórico, pedidos, unidades, saldo, última compra y frecuentes.

### 3.2 Snapshot de contacto

Cotizaciones y pedidos guardan su propio snapshot:

```text
customer_id NULLABLE
customer_name_snapshot NOT NULL para cotización
contact_phone_snapshot NULLABLE
contact_email_snapshot NULLABLE
document_snapshot NULLABLE
address_snapshot NULLABLE
```

- Pedido sin cliente: permitido; el nombre puede ser `Venta sin cliente`.
- Cotización: exige nombre y al menos teléfono o email.

## 4. Secuencias documentales

#### `document_sequences`

```text
document_type quote|order|receipt PK
prefix TEXT NOT NULL DEFAULT ''
next_value INTEGER NOT NULL CHECK > 0
padding INTEGER NOT NULL DEFAULT 5
updated_at
```

- Consumir número y crear documento en la misma transacción `BEGIN IMMEDIATE`.
- Si la transacción revierte, el número no se consume.
- Después de un commit el número nunca se reutiliza; se aceptan huecos por
  anulación/corrección.
- Un reintento usa `idempotency_key`; devuelve el documento ya creado.
- Cambiar `next_value` requiere que sea mayor a todos los números existentes y
  registra auditoría.

## 5. Cotizaciones y presupuestos

### 5.1 `quotes`

```text
id, document_number, status open|converted|closed
customer_id NULLABLE + snapshot de contacto
currency USD
business_date, expires_at NULLABLE
items_subtotal_minor, general_discount_minor
tax_enabled, tax_rate_basis_points, tax_minor, total_minor
payment_terms_snapshot, delivery_terms_snapshot, conditions_snapshot
notes NULLABLE
converted_order_id NULLABLE
closed_at NULLABLE, close_reason NULLABLE
revision, created_by_user_id, created_at, updated_at
```

- Umbral de revisión no cambia el estado; es una consulta por antigüedad.
- `converted` conserva la cotización. El pedido apunta a `source_quote_id`.
- Convertir es idempotente: una cotización solo produce un pedido.
- Editar una cotización convertida no altera el pedido ya creado.

### 5.2 `quote_items`

```text
id, quote_id, sort_order
product_id NULLABLE, product_variant_id NULLABLE
category_name_snapshot, product_name_snapshot, variant_name_snapshot
description_snapshot, quantity INTEGER > 0
componentes monetarios definidos en §2.3
is_custom BOOL
reference_image_id NULLABLE
created_at
```

#### `quote_attachments`

```text
id, quote_id, quote_item_id NULLABLE
kind product_image|uploaded_reference
local_path, mime_type, byte_size, checksum_sha256
sort_order, include_in_pdf, created_at, archived_at
```

- Nunca guardar Data URL/base64 en SQLite.
- Una referencia cargada desde equipo se copia al directorio administrado antes
  de confirmar el documento.

#### `quote_events`

Estados/eventos: `created`, `edited`, `previewed`, `exported`, `emailed`,
`closed`, `reopened`, `converted`.

## 6. Pedidos

### 6.1 `orders`

```text
id, document_number
source_quote_id NULLABLE UNIQUE
status pending|done|delivered
cut_requested BOOL NOT NULL DEFAULT false
customer_id NULLABLE + snapshot de contacto
currency USD, business_date
items_subtotal_minor, general_discount_minor
tax_enabled, tax_rate_basis_points, tax_minor, total_minor
notes NULLABLE
done_at NULLABLE, delivered_at NULLABLE
revision, created_by_user_id, created_at, updated_at
```

Invariantes:

- `cut_requested=true` solo es válido en `pending`.
- Marcar `done` limpia `cut_requested` en la misma transacción y registra evento.
- `delivered` exige haber pasado por `done`; la transición puede hacerse en una
  sola acción que genere ambos eventos si el administrador confirma.
- Entregar con saldo muestra advertencia pero se permite.
- Volver de `done/delivered` a `pending` requiere confirmación y auditoría.

### 6.2 `order_items`

Misma forma monetaria/snapshot que `quote_items`; agrega `source_quote_item_id`
nullable. No consulta precios actuales para mostrar históricos.

### 6.3 `order_events`

```text
id, order_id, event_type, from_status, to_status
before_json NULLABLE, after_json NULLABLE
actor_user_id, created_at
```

Eventos mínimos: `created`, `edited`, `cut_requested`, `cut_cancelled`, `done`,
`reopened`, `delivered`, `payment_added`, `payment_voided`, `receipt_created`.

## 7. Pagos y recibos

### 7.1 Configuración

#### `payment_methods`

```text
id, code UNIQUE, name, kind cash|mobile|bank_transfer|crypto|other
default_currency USD|VES|USDT, requires_bank, is_active, sort_order
```

#### `banks`

```text
id, name, account_label, account_last4 NULLABLE, is_active, sort_order
```

No guardar claves, contraseñas ni tokens en estas tablas.

Implementación V1 del corte SET-A3 (local): `payment_methods` es la tabla
existente de `0015_payments.sql` y conserva `code`, `label`, `currency`,
`is_active` y `display_order`. `payment_method_settings` contiene la revisión y
auditoría de edición sin cambiar la moneda ni el código histórico. Las
referencias visibles que conceptualmente cubrían `banks` se implementan como
`payment_method_accounts` con `method_code`, etiqueta, detalle, activo y orden;
no guardan credenciales, tokens ni claves y una cuenta persistida se desactiva
en lugar de eliminarse. La tabla conceptual `banks` no se crea en este corte.

### 7.2 `payments`

```text
id, order_id FK
status confirmed|voided
received_amount_minor, received_currency
applied_amount_usd_minor
exchange_rate_bs_per_usd_minor4 NULLABLE
exchange_rate_source NULLABLE
payment_method_id, bank_id NULLABLE
reference TEXT NULLABLE, notes TEXT NULLABLE
received_at, business_date
voided_at NULLABLE, void_reason NULLABLE, replacement_payment_id NULLABLE
created_by_user_id, created_at
```

- Monto recibido debe ser mayor que cero.
- VES requiere snapshot de tasa. USD/USDT no lo requieren en V1; USDT aplica
  1:1 USD salvo que una versión futura defina otra política.
- No se permite aplicar más que el saldo pendiente en V1; no existe módulo de
  crédito/sobrepago.
- Estado de pago se deriva de pagos `confirmed`:
  - `unpaid`: aplicado = 0 y total > 0;
  - `partial`: 0 < aplicado < total;
  - `paid`: aplicado >= total o total = 0.
- Un pedido gratuito es `paid` sin crear un pago cero.

### 7.3 `receipts`

```text
id, document_number UNIQUE, order_id
customer/contact snapshot
totals snapshot + paid/balance snapshot
generated_for_payment_id NULLABLE
created_by_user_id, created_at
```

Los items se leen del snapshot del pedido/revisión vigente al emitir el recibo.
Regenerar el archivo no consume otra secuencia; emitir un recibo corregido sí
crea otro registro y relaciona `supersedes_receipt_id`.

## 8. Empresa y configuración

### 8.1 Tablas explícitas

- `company_profile`: identidad, RIF, teléfonos, dirección, correo y `logo_path`.
- `document_settings`: IVA default, textos, condiciones y tiempo de entrega.
- `reminder_settings`: días para hecho sin entregar, cotización antigua e
  inactividad de cliente.
- `website_settings`: publicación automática, última tasa publicada y estado.
- `lan_settings`: activación, puerto preferido y nombre visible; ningún token.
- `backup_settings`: automático, hora local, retención (máximo 7), destino.
- `export_settings`: carpeta por defecto.

Usar una fila identificada (`id='default'`) por tabla. Evitar un JSON genérico
para reglas que necesitan constraints o consultas.

Implementación V1 del corte SET-A4 (local): `export_settings` conserva una
preferencia de texto (`default_folder`) con revisión optimista, auditoría y
límite de 512 caracteres. El valor es solo una sugerencia; el navegador decide
la ubicación final de cada descarga y el Worker no accede al sistema de
archivos. No se guardan rutas como credenciales ni contenido Base64.

Implementación local del corte WEB-A1: `website_settings` conserva una fila
`default` con estado, métricas derivadas, errores, revisión y preferencia de
publicación automática. `exchange_rates` conserva una única tasa vigente y su
historial en centésimas de BsF por USD (`10050` = `100.50 BsF`). El Worker
expone estos datos mediante endpoints privados y audita las escrituras; la
publicación real, analíticas, banners y archivos R2 siguen fuera de este corte.

### 8.2 Secretos

Credenciales de email, Turso, OAuth Drive y tokens LAN viven en el almacén
seguro del sistema operativo. SQLite guarda solo `secret_ref`, proveedor,
estado, timestamps y metadatos no sensibles.

## 9. Seguridad local y dispositivos

### 9.1 Tablas

- `users`: usuario administrador, hash de contraseña, estado y timestamps.
- `roles`, `permissions`, `user_roles`, `role_permissions`: preparados para
  futuro; V1 incluye un rol `admin` y no expone editor complejo.
- `sessions`: hash del token, usuario, expiración, revocación, último uso.
- `authorized_devices`: nombre, fingerprint público, hash de credencial,
  fecha de pairing, expiración, último uso y revocación.

Para V1 online, las tablas local-first de sesiones y dispositivos no se
implementan como ese modelo operativo. Auth0 Universal Login es la autoridad de
identidad, contraseña y recuperación; el Worker valida el callback y mantiene
una sesión BFF opaca en `auth_sessions` para expiración, revocación y auditoría.
La vista de Configuración enlaza al logout same-origin del BFF. Cloudflare
Access queda como rollback durante el cutover y no se combina con Auth0. Véase
`docs/decisions/0020-auth0-bff-login.md`.

Reglas:

- contraseña con Argon2id; parámetros versionados junto al hash;
- nunca almacenar token de sesión/pairing en claro;
- comparación constante;
- sesión desktop persistente revocable;
- pairing LAN y threat model quedan bloqueados hasta el spike específico.

## 10. Marketing y correo

### 10.1 `email_templates`

```text
id, name, subject_template, body_template, is_active,
revision, created_at, updated_at, archived_at
```

### 10.2 `marketing_campaigns`

```text
id, name
status draft|scheduled|sending|sent|cancelled|failed
channel email
segment_definition_json
subject_snapshot, body_snapshot
scheduled_at NULLABLE, started_at NULLABLE, completed_at NULLABLE
created_by_user_id, revision, created_at, updated_at
```

### 10.3 `campaign_recipients`

```text
id, campaign_id, customer_id NULLABLE
name_snapshot, email_snapshot
status pending|queued|sent|delivered|failed|unsubscribed|skipped
provider_message_id NULLABLE, error_code NULLABLE, error_message NULLABLE
sent_at NULLABLE, delivered_at NULLABLE
responded_at NULLABLE, response_source manual|email NULLABLE
converted_order_id NULLABLE UNIQUE
created_at, updated_at
```

- Destinatarios se materializan y confirman antes de enviar.
- No recalcular el segmento durante un envío.
- `email_outbox` conserva payload, intentos, próximo intento y error.
- Respuesta V1 puede marcarse manualmente; no inferirla de aperturas.
- Conversión/ingreso de campaña solo existe si un pedido se vincula
  explícitamente a un destinatario.
- Ingreso = suma de totales USD de pedidos vinculados no anulados.
- Tasa de respuesta = destinatarios con `responded_at` / enviados.
- Tasa de conversión = destinatarios con pedido vinculado / enviados.
- Las cifras demo actuales no son datos migrables.

## 11. Auditoría

#### `audit_log`

```text
id, actor_user_id NULLABLE
action, entity_type, entity_id
before_json NULLABLE, after_json NULLABLE
correlation_id, created_at
```

- Append-only.
- No guardar contraseñas, tokens, archivos ni cuerpos completos de secretos.
- Datos personales solo cuando sean imprescindibles para explicar el cambio.
- Retención V1: indefinida dentro del backup local; política futura separada.

## 12. Sync pública

### 12.1 `sync_outbox`

```text
id, entity_type, entity_id, operation upsert|delete
payload_version, payload_json, idempotency_key UNIQUE
created_at, attempts, next_attempt_at, last_error, synced_at
```

Allowlist V1:

```text
category
product
product_variant
product_image
product_keyword
quantity_discount
exchange_rate
banner
```

Todo otro `entity_type` se rechaza antes de persistir/publicar. Los payloads no
contienen clientes, documentos, pagos, campañas, usuarios, notas ni auditoría.

### 12.2 `sync_state`

Guarda cursor/versión pública, última ejecución, último éxito y error resumido.
SQLite sigue siendo autoridad. No existe resolución bidireccional V1.

## 13. Backups

### 13.1 `backup_history`

```text
id, kind automatic|manual|pre_restore
destination local|google_drive
status running|completed|failed|deleted
local_path NULLABLE, remote_file_id NULLABLE
byte_size NULLABLE, checksum_sha256 NULLABLE
started_at, completed_at NULLABLE, error_message NULLABLE
```

- Crear mediante Online Backup API/`VACUUM INTO`, nunca copiando una DB activa.
- Verificar apertura, `integrity_check`, versión de schema y checksum.
- Retención Drive: máximo siete backups diarios completados.
- Restaurar: validar -> backup preventivo -> pausar escrituras -> restaurar ->
  integrity/FK -> reabrir -> auditar.
- Historial registra la operación; OAuth/token nunca entra a SQLite.

## 14. Contrato API local `/api/v1`

### 14.1 Representaciones comunes

```ts
type Uuid = string;
type UtcTimestamp = string;
type MinorUnits = string;
type Currency = "USD" | "VES" | "USDT";

interface MoneyDto {
  amountMinor: MinorUnits;
  currency: Currency;
}

interface PageDto<T> {
  items: T[];
  nextCursor: string | null;
}

interface ApiErrorDto {
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
  correlationId: string;
}
```

- Enums del API en inglés estable; traducción solo en UI.
- Fechas relativas (`hace 2 días`) nunca viajan en DTO; se derivan en UI.
- Totales/saldos llegan calculados por core.
- Comandos de creación aceptan `idempotencyKey`.
- Ediciones aceptan `expectedRevision`.

### 14.2 Recursos y comandos mínimos

```text
GET/POST/PATCH  /customers
GET             /customers/{id}/summary
GET/POST/PATCH  /products, /categories
GET/POST/PATCH  /quotes
POST            /quotes/{id}/convert
POST            /quotes/{id}/close|reopen
GET/POST/PATCH  /orders
POST            /orders/{id}/request-cut|cancel-cut
POST            /orders/{id}/mark-done|mark-delivered|reopen
GET/POST         /orders/{id}/payments
POST             /payments/{id}/void
GET/POST         /orders/{id}/receipts
GET/POST/PATCH  /marketing/campaigns
POST             /marketing/campaigns/{id}/materialize-recipients
POST             /marketing/campaigns/{id}/send|cancel
GET/PATCH        /settings/{area}
POST             /sync/run
GET              /sync/status
POST             /backups
POST             /backups/{id}/restore
```

Los verbos de negocio son comandos explícitos; no se representan mediante un
`PATCH status` genérico.

## 15. Orden de migraciones futuras

Cada grupo es una migración y tarea aprobable independiente:

1. Fundaciones: empresa, settings, secuencias, auditoría.
2. Clientes y notas.
3. Cotizaciones, items, adjuntos y eventos.
4. Pedidos, items y eventos.
5. Métodos, bancos, pagos y recibos.
6. Usuarios/sesiones; dispositivos después del spike LAN.
7. Marketing, destinatarios y cola de email después del spike proveedor.
8. Sync outbox/state después del spike Turso Cloud.
9. Backup history/settings después del spike Drive.

Cada migración debe probar:

- aplicar sobre base vacía y base de la versión anterior;
- reejecución controlada/idempotencia del runner;
- `integrity_check` y `foreign_key_check`;
- constraints de estados/dinero;
- rollback mediante copia pre-migración, no SQL destructivo improvisado.

## 16. Qué puede delegarse a una IA menor

Permitido una vez exista el DTO/recurso correspondiente:

- componentes React y responsive;
- estados loading/error/empty;
- formularios y validación de formato superficial;
- adaptadores de DTO a view-model;
- pruebas visuales y de componentes;
- fixtures claramente marcados como demo.

No delegar sin revisión del agente principal:

- migraciones SQL;
- cálculos monetarios, descuentos, IVA, saldos y tasas;
- secuencias e idempotencia;
- transiciones de estados;
- auth, sesiones, pairing y secretos;
- backup/restore;
- allowlist o payloads de sync;
- conversión quote -> order;
- anulaciones/correcciones y auditoría.

## 17. Decisiones bloqueadas por spikes, no por diseño de UI

- proveedor y comportamiento exacto de email;
- OAuth/cifrado de backups Drive;
- pairing y seguridad LAN;
- proveedor definitivo de imágenes;
- plantilla final de recibo y motor PDF;
- creación/configuración de Turso Cloud.

Ninguna de estas decisiones impide implementar primero clientes y el core
monetario/documental local.
