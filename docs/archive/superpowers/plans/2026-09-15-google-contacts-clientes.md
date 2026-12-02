# Google Contacts para Clientes — Implementation Plan

> **Para Luna max:** ejecutar este plan en una sola identidad, corte por corte,
> siguiendo el orden del repositorio: implementar → verificar localmente →
> revisar código y UI en navegador → corregir → comprobar → documentar. No crear
> subagentes auxiliares. Cada corte requiere aprobación del dueño antes de
> modificar código, esquema, configuración o servicios externos.

**Objetivo:** leer de forma unidireccional los contactos de la cuenta Google
usada por atención, detectar cambios, preparar una bandeja depurada y permitir
crear, vincular o actualizar Clientes solo después de una confirmación explícita;
ofrecer actualización manual y refresco automático aproximado cada doce horas.

**Arquitectura:** el navegador administrativo nunca llama a Google ni recibe
tokens. El Worker administrativo ejecuta OAuth 2.0 web-server, consulta People
API y conserva en Turso una réplica mínima, ejecuciones, vínculos y propuestas.
El cron existente de cinco minutos evalúa una guarda durable
`next_eligible_at`; por tanto, el refresco de contactos no cambia la frecuencia
de reconciliación de media, correo o retención. El refresco automático solo
trae y clasifica cambios: nunca escribe silenciosamente en `customers`.

**Tecnología:** TypeScript, React 19, Cloudflare Workers/Wrangler, Turso/libSQL,
Google People API por HTTPS, OAuth 2.0 con acceso offline y Web Crypto AES-GCM.

**Especificación:** `SPECS.md` §9 Clientes; `docs/STYLE.md` §§29–30 y 45–48;
`ROADMAP.md` §Estado vigente y siguiente corte; antecedente histórico
`docs/archive/superpowers/plans/2026-09-10-web-quotes-google-contacts.md`.

## Restricciones globales

- Este documento no autoriza implementación, migraciones remotas, proyecto
  Google, OAuth consent screen, secrets, cron, despliegue ni datos reales.
- Turso Cloud continúa como única base operativa; no crear SQLite operativo,
  servicio auxiliar, Tauri, Supabase ni un Worker separado.
- Dirección única Google Contacts → Publiex. No escribir, fusionar ni borrar en
  Google y no integrar WhatsApp API, chats ni webhooks.
- People API no informa que un contacto haya sido usado en WhatsApp. Solo puede
  leer contactos ya guardados/sincronizados en la cuenta Google consentida.
  El origen debe validarse con un contacto ficticio antes de implementar.
- `phone` sigue siendo el único teléfono canónico nuevo de Cliente, en E.164.
  `whatsapp_available` continúa siendo una declaración separada; no se infiere
  de Google salvo política expresa aprobada para una cuenta/grupo dedicado.
- No guardar respuesta cruda de People API, fotos, cumpleaños, notas, grupos no
  seleccionados ni otros campos no necesarios. No registrar nombres, teléfonos,
  correos, códigos OAuth, access tokens, refresh tokens ni respuestas crudas.
- Toda alta/actualización masiva tiene preview, normalización, deduplicación,
  excepciones y confirmación explícita. Nunca sobrescribir un Cliente en segundo
  plano.
- Staging usa cuenta y contactos ficticios, cliente OAuth, redirect URI, clave
  de cifrado y Turso separados. Producción requiere otro gate y aprobación.
- El número definitivo de migración se asigna al crear cada rama corta desde
  `main`; a 2026-09-15 la última migración integrada es `0043`.
- Cada corte ejecuta `pnpm check`; todo cambio visual requiere revisión real en
  1280×720 y 393×852, sin overflow, errores de página ni secretos en el bundle.

---

## 1. Hechos confirmados y límite funcional

1. `customers` conserva una sola pareja operativa `phone` +
   `whatsapp_available`; no tiene procedencia por campo ni múltiples teléfonos.
2. `normalizeCustomerPhone()` acepta E.164 y el fallback local venezolano; no
   debe ampliarse globalmente sin cambiar contrato y pruebas existentes.
3. El Worker ya centraliza autenticación, rutas privadas, Turso, idempotencia,
   auditoría y el `scheduled()` de cinco minutos.
4. Gmail usa OAuth con `gmail.send`, pero esos permisos, cuenta y token no dan
   acceso a contactos. Google Contacts tendrá alcance, conexión, estado y
   secretos independientes.
5. El antecedente del 2026-09-10 aplazó esta integración; no constituye
   autorización. `ROADMAP.md` debe asignarle prioridad y código de corte antes de
   comenzar.
6. `people.connections.list` admite páginas de hasta 1000, `nextSyncToken`,
   cambios incrementales, tombstones `metadata.deleted` y el alcance mínimo
   `contacts.readonly`. El sync token vence aproximadamente a los siete días;
   `EXPIRED_SYNC_TOKEN` obliga a una lectura completa.

## 2. Decisiones que deben cerrarse antes del primer corte

**Recomendación funcional:** una sola cuenta Google de atención por entorno y,
si la agenda contiene contactos personales, un grupo Google dedicado a
Publiex. Importar todos los contactos con teléfono solo es aceptable si la
cuenta es exclusivamente empresarial.

El dueño debe decidir y registrar en una ADR:

1. Cuenta de origen y recorrido real: teléfono/plataforma que guarda los
   contactos, cuenta Google seleccionada y prueba de que un contacto ficticio
   nuevo aparece en Google Contacts y People API. El botón Publiex no fuerza la
   subida del teléfono.
2. Alcance de selección: todos los contactos tipo `CONTACT` con teléfono o solo
   miembros de un grupo comercial identificado por `resourceName`. Recomendado:
   grupo dedicado cuando la cuenta no sea exclusiva.
3. Semántica WhatsApp: mantener `whatsapp_available=false` por defecto, o
   permitir que el operador lo marque por fila/lote durante la confirmación.
   Recomendado: selección explícita, nunca inferencia invisible.
4. Titularidad: quién puede conectar/desconectar Google y confirmar lotes. Se
   recomienda el permiso nuevo `customers.contacts.manage`, concedido inicialmente
   solo a `owner_admin`. Antes de implementarlo hay que resolver cómo Auth0
   entrega o consulta ese permiso; hoy el fallback owner-only de Settings no es
   una frontera suficiente para custodiar OAuth.
5. Custodia del refresh token. Recomendado para conexión desde la UI: cifrado
   AES-GCM en Turso con una clave `GOOGLE_CONTACTS_TOKEN_ENCRYPTION_KEY` guardada
   como secret de Worker y rotación documentada. Alternativa más simple:
   refresh token cargado manualmente como secret, sin botón de conexión OAuth.
6. Periodicidad: intervalo aproximado de 12 horas desde la última ejecución
   exitosa/elegible, aprovechando el cron actual. Si el dueño necesita horas
   exactas, aprobar `08:00`/`20:00 America/Caracas` y convertirlas a UTC; los
   Cron Triggers de Cloudflare se expresan en UTC.
7. Retención: recomendación de 30 días para ejecuciones/propuestas resueltas y
   90 días para errores agregados; vínculos y tombstones de origen se conservan
   mientras exista el Cliente o hasta una purga owner-only aprobada.

No comenzar migración ni OAuth mientras 1–6 estén abiertos.

## 3. Modelo de datos propuesto

Una migración aditiva crea tablas enfocadas; no añade columnas de Google a
`customers` ni guarda JSON crudo.

### `google_contact_connections`

- `id`, `provider='google_people'`, `google_subject_hash`,
  `account_email_masked`, `status` (`disconnected|ready|reauthorization_required|error`).
- `encrypted_refresh_token`, `token_iv`, `token_key_version`; nunca access token
  persistente.
- `granted_scopes`, `source_group_resource_name`, `sync_token`,
  `sync_parameters_version`.
- `last_attempt_at`, `last_success_at`, `next_eligible_at`,
  `last_error_code`, `lease_owner`, `lease_expires_at`, `revision`, auditoría.
- Un solo vínculo activo por entorno en V1; no fijar IDs de cuenta en código.

### `google_contact_records`

- PK interna y UNIQUE `(connection_id, resource_name)`; guardar
  `previous_resource_name` para reconciliar cambios de identidad reportados por
  Google.
- `source_etag`, `source_updated_at`, `source_deleted_at`.
- Nombre mínimo: `source_display_name`, `normalized_display_name`; correo
  primario normalizado; sin fotos ni campos ajenos.
- `first_seen_at`, `last_seen_at`, `last_sync_run_id`.

### `google_contact_phones`

- FK a record, `source_value`, `canonical_e164`, `source_primary`, `type` y
  `normalization_status` (`valid|ambiguous|invalid`).
- UNIQUE por `(record_id, canonical_e164)` cuando sea no nulo.
- Conservar múltiples teléfonos en la réplica; elegir uno expresamente para el
  único `customers.phone`.

### `google_contact_customer_links`

- UNIQUE por contacto Google y por `(connection_id, customer_id)` en V1.
- `customer_id`, teléfono elegido, estado `active|source_deleted|detached`,
  `linked_at`, `linked_by`, `last_applied_name`, `last_applied_phone`,
  `last_applied_email`, `last_applied_whatsapp_available`.
- Los `last_applied_*` son la base para comparar cambios de Google, cambios del
  CRM y detectar conflicto de tres vías; no convierten Google en autoridad.

### `google_contact_sync_runs` y `google_contact_proposals`

- Run: `id`, trigger `manual|scheduled`, estado
  `running|ready_for_review|no_changes|failed|cancelled`, cursor inicial/final,
  conteos allowlisted, tiempos, actor y error categorizado.
- Proposal: FK a run/record, acción
  `create_customer|link_customer|update_customer|mark_source_deleted|ignore`,
  clasificación `new|exact_phone|exact_email|duplicate_source|local_conflict|invalid`,
  Cliente candidato, valores fuente/propuestos, campos en conflicto, decisión
  `pending|accepted|rejected|superseded`, actor y timestamps.
- UNIQUE `(run_id, contact_record_id)` y exclusión de propuestas pendientes
  duplicadas para el mismo contacto. Las propuestas resueltas son evidencia de
  auditoría, no una cola que se reejecuta.

La migración añade índices por E.164, estado de propuesta, `next_eligible_at` y
lease. Añade el permiso `customers.contacts.manage` y lo asigna a
`owner_admin`, una vez aprobada su resolución bajo Auth0.

## 4. Normalización, deduplicación y conflictos

### Nombre y tipo

- Aplicar NFKC, retirar controles, trim y colapsar whitespace. No aplicar
  Title Case, retirar emojis, traducir, invertir nombres ni expandir abreviaturas
  automáticamente: puede dañar razones sociales y apodos.
- Preferir el nombre marcado `primary`; si falta, construir una sugerencia desde
  `givenName`/`familyName`; sin nombre usable, mostrar `Sin nombre` solo en el
  preview y exigir edición antes de crear el Cliente.
- No inferir persona/empresa por el texto. Preview inicia en `persona` y permite
  cambiar a `empresa`, razón social y nombre comercial antes de confirmar.

### Teléfono y correo

- Preferir `phoneNumbers[].canonicalForm` si cumple E.164; si falta, aplicar
  `normalizeCustomerPhone()` al valor visible. Un número internacional sin `+`
  que no sea resoluble con la regla venezolana queda `ambiguous`.
- Si hay varios E.164 válidos, el primario Google es solo sugerencia; el operador
  elige el canónico que irá a Cliente.
- Correo: trim, comparación case-insensitive y validación existente; no cambiar
  el texto local de un correo ya almacenado solo por capitalización.

### Orden de coincidencia

1. Vínculo existente por `resourceName` o `previousResourceNames`.
2. Único Cliente activo con E.164 exacto: propuesta `link_customer`.
3. Sin teléfono válido, único email exacto: sugerencia manual, nunca enlace
   automático.
4. Coincidencia solo por nombre: indicio visual, nunca fusión.
5. Más de un contacto Google con el mismo E.164, más de un Cliente candidato,
   teléfono compartido o país ambiguo: `duplicate_source`/`local_conflict`.
6. Sin coincidencia: `create_customer`.

### Actualización de un vínculo

- Si Google no cambió un campo, conservar Cliente.
- Si Google cambió y Cliente aún coincide con `last_applied_*`, proponer el
  cambio como seguro, pero esperar confirmación.
- Si Google y Cliente cambiaron desde la base, mostrar ambos valores y exigir
  `Conservar Cliente` o `Usar Google` por campo.
- Una baja Google marca el vínculo `source_deleted`; no archiva Cliente, no
  borra notas/cotizaciones/pedidos y no despeja datos comerciales.
- Confirmar un lote usa transacción, idempotencia UUID por lote y revisiones
  actuales de Clientes. Si una revisión cambió, no aplicar esa fila, reportar
  conflicto y conservar el resto solo si el contrato aprobado permite resultado
  parcial; recomendación: transacción por fila y resumen durable, no una
  transacción gigante.

## 5. Contratos y rutas privadas

Crear `packages/api-contract/src/google-contacts.ts` y su test; exportarlo desde
`packages/api-contract/src/index.ts`.

Interfaces mínimas:

```ts
type GoogleContactsConnectionStatus =
  | "disconnected"
  | "ready"
  | "reauthorization_required"
  | "error";

type GoogleContactProposalAction =
  | "create_customer"
  | "link_customer"
  | "update_customer"
  | "mark_source_deleted"
  | "ignore";

interface ConfirmGoogleContactProposal {
  proposal_id: string;
  decision: "accept" | "reject";
  customer_id?: string;
  customer_revision?: number;
  customer_type?: "persona" | "empresa";
  chosen_phone?: string | null;
  normalized_name?: string | null;
  email?: string | null;
  whatsapp_available?: boolean;
  field_resolutions?: Record<string, "keep_customer" | "use_google">;
}
```

Rutas propuestas, todas same-origin, `no-store`, autenticadas y autorizadas con
`customers.contacts.manage`:

- `GET /api/v1/customer-contact-import/google/status`: estado enmascarado,
  última tentativa/éxito, próximo intento, conteos y reautorización; nunca token.
- `POST /api/v1/customer-contact-import/google/oauth/start`: crea state de un
  solo uso, enlazado a sesión, redirect exacto y expiración corta; responde URL.
- `GET /auth/google-contacts/callback`: valida state/sesión/redirect, canjea el
  código server-side, comprueba scope y cuenta, cifra refresh token y redirige a
  `/customers?contacts=connected`; nunca coloca tokens o errores sensibles en URL.
- `POST /api/v1/customer-contact-import/google/disconnect`: confirmación e
  idempotencia; revoca si es posible, borra material de token y detiene schedule,
  sin borrar Clientes, vínculos ni auditoría.
- `POST /api/v1/customer-contact-import/google/sync`: reclama lease y ejecuta
  refresco manual; devuelve run o `409 SYNC_ALREADY_RUNNING`.
- `GET /api/v1/customer-contact-import/google/runs/:id`: progreso y resumen.
- `GET /api/v1/customer-contact-import/google/proposals`: filtros, paginación y
  preview sin payload crudo.
- `POST /api/v1/customer-contact-import/google/proposals/confirm`: requiere
  `Idempotency-Key`, decisiones exactas y revisiones; devuelve aplicadas,
  rechazadas y conflictos.

No reutilizar endpoints genéricos de Settings para tokens ni aceptar
`resourceName`, `customer_id` o valores propuestos fuera de una propuesta
server-side vigente.

## 6. OAuth y proveedor server-side

Archivos nuevos previstos:

- `apps/api-worker/src/google-contacts-oauth.ts`: state de un uso, URLs, canje,
  refresh, revocación, validación de scope/cuenta y cifrado.
- `apps/api-worker/src/google-contacts-provider.ts`: interfaz y adaptador HTTPS
  de `people/me/connections` con límites de respuesta, timeouts y errores
  tipados.
- Tests homónimos con fetch inyectable; ninguna llamada real.

Reglas:

- Alcance único `https://www.googleapis.com/auth/contacts.readonly`, separado de
  Gmail; `access_type=offline`, consentimiento contextual y state aleatorio de
  uso único. No pedir alcance de escritura.
- Redirect URI HTTPS exacto por entorno. El callback verifica que la sesión que
  inició OAuth sigue autorizada; state expira y se consume atómicamente.
- Persistir solo refresh token cifrado; access token vive en memoria durante la
  invocación. No devolver tokens al frontend.
- `invalid_grant`, 401/403 o scope ausente cambian a
  `reauthorization_required`; 408/429/5xx/red son temporales con backoff acotado
  y no destruyen el cursor vigente.
- La app OAuth externa en estado Testing puede expirar refresh tokens a los
  siete días. Staging debe probar reautorización; producción no se activa hasta
  definir publicación/verificación o política Workspace aplicable.

## 7. Sincronización incremental y agenda automática

Crear:

- `apps/api-worker/src/google-contacts-sync.ts`: coordinador puro.
- `apps/api-worker/src/google-contacts-repository.ts`: conexión, réplica, runs,
  leases, propuestas, confirmación y auditoría.
- Tests homónimos y casos programados en
  `apps/api-worker/src/google-contacts-schedule.test.ts`.

Algoritmo de una ejecución:

1. Verificar flag `GOOGLE_CONTACTS_SYNC_ENABLED`, conexión `ready` y, para cron,
   `next_eligible_at <= now`.
2. Reclamar lease durable con vencimiento; manual y cron compiten por la misma
   guarda. Un Worker caído permite recuperar lease sin duplicar propuestas.
3. Refrescar access token y llamar `connections.list` con `people/me`,
   `sources=READ_SOURCE_TYPE_CONTACT`, `pageSize=1000` y el mismo
   `personFields=names,phoneNumbers,emailAddresses,metadata` en todas las páginas.
   Añadir `memberships` solo si se aprueba filtrado por grupo.
4. Primera lectura: `requestSyncToken=true`; incremental: `syncToken` vigente.
   Ante `EXPIRED_SYNC_TOKEN`, iniciar full sync nueva sin invalidar el cursor ni
   aplicar bajas hasta completar todas las páginas.
5. Guardar cada página dentro del run, pero mantener staging lógico. Solo la
   última página puede promover `nextSyncToken`, actualizar `last_success_at` y
   fijar `next_eligible_at = success + 12h`.
6. Generar/superseder propuestas de forma determinista con las reglas §4. Un
   fallo intermedio conserva cursor anterior, no produce bajas masivas y deja
   un error reintentable.
7. Logs allowlisted: event, trigger, status, conteos, duración, error_kind y
   request/run id. Cero PII.

El `scheduled()` actual mantiene su cron `*/5 * * * *` y agrega
`runScheduledGoogleContactsSync(env)` al coordinador. No agregar otro trigger
salvo que una medición pruebe que la guarda durable es insuficiente. La
ejecución es acotada; si el volumen real no cabe de forma segura en una
invocación, detener el corte y diseñar continuación durable antes de producción.

## 8. UI de Clientes y Ajustes

La bandeja vive en Clientes porque allí se revisa y aplica; Ajustes solo posee
la conexión y política.

Archivos previstos:

- Crear `apps/admin-ui/src/features/customers/GoogleContactsImportPanel.tsx` y
  `.test.tsx`.
- Crear `apps/admin-ui/src/features/customers/google-contacts-api.ts` y
  `.test.ts`.
- Modificar `CustomersPage.tsx` y `customers.css`.
- Crear `apps/admin-ui/src/features/settings/GoogleContactsSettings.tsx` y
  `.test.tsx`; modificar `SettingsPage.tsx`, `settings-api.ts` y `settings.css`.

Clientes muestra `Actualizar contactos`, última sincronización correcta,
próxima actualización aproximada, estado/progreso y badge de pendientes. El
preview separa `Nuevos`, `Coincidencias`, `Conflictos`, `Inválidos` y
`Eliminados en Google`; cada fila muestra origen → valor normalizado → Cliente
candidato, selector de teléfono, edición de nombre/tipo/email, declaración
WhatsApp y decisión. No habilitar `Confirmar seleccionados` mientras haya una
fila seleccionada sin resolución válida.

Ajustes muestra cuenta enmascarada, alcance readonly, estado, origen/grupo,
intervalo informativo, `Conectar/Reautorizar` y `Desconectar` con confirmación.
No mezclar esta operación con el guardado general secuencial de Settings: OAuth
y desconexión tienen estados y errores propios.

Estados obligatorios: desconectado, conectando, sincronizando, listo sin cambios,
pendientes, conflicto, error temporal, reautorización y sin conexión. Una acción
solo aparece completada tras respuesta confirmada. En móvil, controles de 44 px,
tarjetas apiladas y acciones a ancho disponible; en escritorio, tabla/lista rica
sin comprimir nombres o teléfonos.

## 9. Cortes ejecutables y pruebas

### GC-A1 — Contrato, seguridad y OAuth

**Archivos:** `SPECS.md`, `docs/STYLE.md`, `ROADMAP.md`, nueva ADR, contrato/tests,
migración aditiva, `internal-auth.ts`, OAuth/provider/tests, rutas en `index.ts`,
tipos de env y Settings de conexión.

- [ ] Cerrar decisiones §2 y registrar explícitamente que People API no detecta
  uso de WhatsApp.
- [ ] Escribir tests fallidos de validadores, permiso, state expirado/reusado,
  callback sin sesión, redirect/scopes, cifrado, `invalid_grant`, respuestas
  sobredimensionadas y ausencia de tokens/PII.
- [ ] Implementar migración/modelo mínimo, autorización y OAuth sin ejecutar
  servicios externos.
- [ ] Verificar focalmente contrato/Worker/UI; ejecutar `pnpm check` y escaneo de
  bundle.
- [ ] Revisar conexión/desconexión en 1280×720 y 393×852 con proveedor fake.
- [ ] Actualizar evidencia local y ROADMAP; cierre Git ordinario conforme ADR
  0013. No desplegar.

### GC-A2 — Lectura, preview y confirmación

**Archivos:** repositorio/sync/tests, rutas, API cliente, panel de Clientes,
tests UI y CSS.

- [ ] Escribir fixtures People sintéticos: varias páginas, varios teléfonos,
  `canonicalForm`, nombre vacío/sucio, email, resourceName previo, baja y etag.
- [ ] Probar full sync e incremental, promoción de cursor solo al final,
  `EXPIRED_SYNC_TOKEN`, 429/5xx, página rota y lease concurrente.
- [ ] Probar deduplicación: vínculo, E.164 único, email único, nombres parecidos,
  teléfonos compartidos, dos contactos Google iguales e inválidos.
- [ ] Probar comparación de tres vías y confirmación idempotente con revisión de
  Cliente, alta, vínculo, actualización parcial, rechazo y baja de origen.
- [ ] Implementar el mínimo hasta pasar tests; no aplicar escrituras desde el
  job de sync.
- [ ] Revisar preview real con fixture amplio en desktop/móvil, teclado, foco,
  lectores de pantalla, sin overflow y conservando selección ante error.
- [ ] Ejecutar `pnpm check`, documentar evidencia y cerrar Git. No desplegar.

### GC-A3 — Refresco automático y observabilidad

**Archivos:** `google-contacts-sync.ts`, schedule/test, `index.ts`, env typings,
`wrangler.jsonc` solo si finalmente se aprueba otro trigger, UI de estado,
ROADMAP/evidencia.

- [ ] Probar flag apagado, desconectado, no elegible, elegible, éxito +12h,
  error sin adelantar éxito/cursor, manual concurrente y lease vencido.
- [ ] Integrar en el cron existente y verificar que media, documentos, Gmail y
  retención siguen ejecutándose independientemente si Contacts falla.
- [ ] Validar logs allowlisted y que `last_attempt_at` nunca se presente como
  última sincronización correcta.
- [ ] Ejecutar `pnpm check`, revisión responsive final y cierre Git. Activación
  remota queda en gates independientes.

## 10. Gate de staging

Requiere autorización externa separada. Orden:

1. Crear cliente OAuth exclusivo de staging, habilitar People API, configurar
   consent screen/test users y redirect exacto; no reutilizar credenciales Gmail.
2. Generar y cargar `GOOGLE_CONTACTS_OAUTH_CLIENT_ID`,
   `GOOGLE_CONTACTS_OAUTH_CLIENT_SECRET`,
   `GOOGLE_CONTACTS_TOKEN_ENCRYPTION_KEY` y flag apagado. No crear `.env` o
   `.dev.vars` con valores reales.
3. Aplicar migración staging por SHA y verificar drift/índices/permisos.
4. Desplegar el SHA exacto con flag apagado; health, sesión y módulos existentes
   deben permanecer operativos.
5. Conectar la cuenta ficticia, verificar scope readonly y ejecutar sync manual:
   contacto nuevo, múltiple teléfono, actualización, duplicado, inválido y baja.
6. Confirmar selectivamente y comprobar Turso, auditoría, recarga, idempotencia y
   que ningún dato fue escrito en Google.
7. Activar flag, observar dos ventanas aproximadas de 12 horas (o usar una guarda
   temporal aislada aprobada), validar cron real/tail sin PII y restaurar la
   política final.
8. Desconectar/reautorizar y probar token revocado/expirado. Limpiar fixtures por
   IDs exactos sin borrar evidencia agregada necesaria.

La evidencia registra commit, versión Worker, migración, cuenta enmascarada,
horas de intento/éxito, conteos, responsive y rollback. Un build, dry-run o sync
local no demuestra staging.

## 11. Gate de producción

Producción no hereda aprobación ni secrets de staging. Antes de activar:

- confirmar cuenta empresarial, grupo/origen, responsable y base legal/aviso de
  privacidad para copiar datos de agenda al CRM;
- resolver publicación/verificación del consentimiento OAuth y vida útil del
  refresh token; crear cliente, redirect, clave de cifrado y secrets nuevos;
- inventariar volumen y estimar primera full sync/cuotas;
- aplicar migración y desplegar SHA exacto primero con flag apagado;
- hacer smoke mínimo con contactos controlados, revisión owner-only y backup
  operativo; activar y observar sin importar masivamente de forma automática.

Supabase, R2, web pública, Vercel, DNS y API de WhatsApp quedan fuera de alcance.

## 12. Rollback

1. Poner `GOOGLE_CONTACTS_SYNC_ENABLED=false`: detiene nuevas lecturas manuales y
   programadas sin afectar cron de los otros subsistemas.
2. Desconectar/revocar la cuenta y eliminar material cifrado; conservar Clientes,
   vínculos/tombstones y auditoría mínima.
3. Redeploy del Worker/UI anterior compatible. La migración es aditiva y no se
   revierte destructivamente.
4. Propuestas pendientes se marcan `cancelled/superseded`; nunca se aplican al
   restaurar una versión.
5. Clientes ya confirmados no se borran ni restauran en bloque. Una corrección
   posterior usa revisiones/auditoría y aprobación por registro o lote nuevo.
6. Verificar después del rollback: CRUD/búsqueda/WhatsApp de Clientes, Settings,
   Gmail, media, documentos y retención continúan funcionando.

## Fuentes técnicas vigentes

- [People API `people.connections.list`](https://developers.google.com/people/api/rest/v1/people.connections/list)
- [People API `Person` y `PhoneNumber.canonicalForm`](https://developers.google.com/people/api/rest/v1/people)
- [OAuth 2.0 para aplicaciones web server-side](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Vigencia y revocación de refresh tokens](https://developers.google.com/identity/protocols/oauth2)
- [Políticas OAuth](https://developers.google.com/identity/protocols/oauth2/policies)
- [Cron Triggers de Cloudflare Workers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
