# F3-A Clientes Core — plan de implementación

**Estado:** T2–T6 implementado localmente y aceptado por revisión de
especificación y calidad. El diff sigue sin commit y no autoriza staging,
push ni despliegue.

**Objetivo:** completar el núcleo operativo de Clientes sobre el Worker y Turso:
búsqueda, alta segura, edición, archivo lógico, revisión optimista,
idempotencia, notas y una UI accesible/responsive. Los agregados comerciales
que dependen de pedidos, cotizaciones y pagos se activarán cuando esos módulos
existan; hasta entonces la interfaz no afirmará valores falsos.

**Arquitectura vigente:** SPA `apps/admin-ui` -> mismo origen
`/api/v1/*` -> `apps/api-worker` -> Turso. El navegador no accede a Turso. La
web pública y Supabase quedan fuera de alcance.

## 1. Decisiones propuestas

Estas decisiones requieren aprobación del dueño antes de implementar:

1. Dividir F3-A en dos cierres:
   - **F3-A Core:** CUS-01/02/03/08/09, búsqueda, alta, edición, archivo,
     concurrencia e idempotencia.
   - **F3-A Comercial:** CUS-04/05/06/07 y métricas calculadas, integrado en F5
     cuando existan pedidos, cotizaciones y pagos reales.
2. Mientras no exista F3-A Comercial, mostrar `Sin datos` o un empty state
   explicativo. No mostrar `0`, `Sin saldo`, filtros por saldo/inactividad ni
   actividad ficticia.
3. Usar `PATCH /api/v1/customers/:id` para edición parcial. `type` es inmutable;
   cambiar Persona/Empresa exige archivar y crear una ficha correcta.
4. Usar `DELETE /api/v1/customers/:id` como archivo lógico. No borra la fila;
   escribe `deleted_at`, incrementa `revision` y registra auditoría.
5. Transportar revisión optimista con `If-Match: "<revision>"`. Una revisión
   vieja devuelve HTTP 409 `REVISION_CONFLICT`; ausencia de `If-Match` devuelve
   HTTP 428 `PRECONDITION_REQUIRED`.
6. Exigir `Idempotency-Key` en `POST`, `PATCH` y `DELETE`. La misma clave con la
   misma operación devuelve el resultado previo; la misma clave con otro hash
   devuelve 409 `IDEMPOTENCY_CONFLICT`.
7. Implementar búsqueda V1 con `LIKE` normalizado y paginación `limit/offset`.
   Buscar por nombre, razón/nombre comercial, documento, teléfono, WhatsApp y
   correo. No introducir FTS5 ni una migración de índices sin evidencia de
   volumen o lentitud.
8. Añadir `customer_notes` en una migración nueva. Las notas son operativas en
   este corte; los agregados comerciales no lo son.
9. No añadir todavía Testing Library/jsdom. Primero extraer helpers puros y
   probar render estático/interacciones de primitivas con la infraestructura
   existente. Una dependencia DOM requerirá aprobación separada si resulta
   indispensable.

## 2. Contratos HTTP cerrados

### Listar y buscar

`GET /api/v1/customers?q=&type=&limit=50&offset=0`

- `q`: opcional, trim, máximo 100 caracteres.
- `type`: opcional, `persona|empresa`.
- `limit`: 1..100, default 50.
- `offset`: entero >= 0, default 0.
- excluye siempre `deleted_at IS NOT NULL`.
- respuesta: `customers`, `total`, `limit`, `offset`, `request_id`.
- el listado devuelve un resumen sin dirección ni otros campos no mostrados.

### Crear

`POST /api/v1/customers`

- requiere Access y `Idempotency-Key` UUID.
- Persona requiere `name`; Empresa requiere `legal_name`.
- límites server-side para todos los strings.
- `document_type` y `document_number` deben enviarse juntos o ambos ausentes.
- email opcional, pero válido si existe.
- devuelve 201 y `ETag: "1"`.

### Obtener

`GET /api/v1/customers/:id`

- devuelve ficha completa y `ETag: "<revision>"`.
- un id con encoding inválido produce 400, nunca una excepción 500.

### Editar

`PATCH /api/v1/customers/:id`

- requiere `If-Match` e `Idempotency-Key`.
- acepta únicamente campos editables; `type` e `id` son inmutables.
- `null` limpia un campo opcional; campo ausente conserva el valor.
- incrementa `revision` una vez y audita `update`.
- devuelve la ficha actualizada y el nuevo `ETag`.

### Archivar

`DELETE /api/v1/customers/:id`

- requiere `If-Match` e `Idempotency-Key`.
- soft-delete, incremento de revisión y auditoría `archive`.
- devuelve 204; el mismo retry idempotente vuelve a devolver 204.

### Notas

- `GET /api/v1/customers/:id/notes`
- `POST /api/v1/customers/:id/notes`
- `PATCH /api/v1/customers/:id/notes/:noteId`

Crear requiere `Idempotency-Key`. Editar requiere `If-Match` de la nota y se
usa para texto/importancia; no existe borrado físico en este corte.

### Errores

Añadir al contrato:

- `VALIDATION_ERROR` -> 400;
- `PRECONDITION_REQUIRED` -> 428;
- `IDEMPOTENCY_CONFLICT` -> 409.

Se conservan `UNAUTHORIZED`, `NOT_FOUND`, `METHOD_NOT_ALLOWED`,
`REVISION_CONFLICT`, `SERVICE_UNAVAILABLE` e `INTERNAL`. Los mensajes no deben
incluir PII, SQL ni secretos.

## 3. Modelo y atomicidad

### Migración `0007_customer_notes.sql`

Crear `customer_notes` con:

- `id TEXT PRIMARY KEY`;
- `customer_id TEXT NOT NULL REFERENCES customers(id)`;
- `text TEXT NOT NULL` con longitud validada en API;
- `is_important INTEGER NOT NULL DEFAULT 0 CHECK (... IN (0,1))`;
- `revision INTEGER NOT NULL DEFAULT 1`;
- `created_by TEXT NOT NULL`;
- `created_at TEXT NOT NULL`;
- `updated_at TEXT NOT NULL`;
- `deleted_at TEXT NULL` reservado para archivo futuro;
- índice por `(customer_id, created_at DESC)`.

No añadir unicidad de documento en este corte: los datos actuales pueden tener
duplicados y esa regla requiere perfilado/migración propios.

### Transacciones

Extender `TursoExecutor` con una operación atómica explícita soportada tanto por
el adaptador Turso como por el ejecutor SQLite de tests. Cada escritura agrupa:

1. reserva/verificación de idempotencia;
2. mutación de dominio;
3. fila de auditoría;
4. persistencia del resultado idempotente.

Si cualquiera falla, no queda cliente/nota sin auditoría ni clave pendiente.
La implementación debe verificar primero la API exacta de
`@tursodatabase/serverless@1.4.0`; no se simulará atomicidad con varias llamadas
independientes.

## 4. Orden TDD y delegación de bajo costo

No ejecutar dos implementadores sobre archivos compartidos. GPT-5.6 Luna de
OpenCode Go implementa por defecto; GPT-5.6 Luna nativo con razonamiento `max`
revisa contratos, configuración, integración, seguridad y visuales. DeepSeek no
se usa por defecto. No se repetirán auditorías equivalentes por tarea.

### Tarea 0 — Crear baseline recuperable

**Responsable:** agente principal.

- Revisar el árbol sucio y ejecutar `pnpm.cmd check`.
- Con aprobación específica, crear un commit checkpoint sin secretos.
- Crear rama/worktree `codex/f3a-clientes-core` desde ese checkpoint.
- No hacer push ni deploy sin aprobación separada.

**Gate:** el worktree reproduce exactamente la UI/API/Turso ya auditada.

### Tarea 1 — Revisión previa del lote servidor

**Modelo:** GPT-5.6 Luna nativo con razonamiento `max`, solo revisión.

- Revisar decisiones 1–9, contratos HTTP, atomicidad y orden TDD.
- Señalar contradicciones, riesgos o instrucciones insuficientes.
- Entregar un brief corregido y cerrado para Luna de OpenCode Go; no editar
  archivos.

**Gate:** el agente principal resuelve cualquier decisión de arquitectura o
esquema antes de iniciar implementación.

### Tarea 2 — Contratos y validación

**Modelo:** GPT-5.6 Luna mediante OpenCode Go
(`router_opencode_go_responses_gpt_5_6_luna`).

**Archivos:**

- `packages/api-contract/src/index.ts`
- `packages/api-contract/src/index.test.ts`

**Primero tests rojos:** query/list response, patch nullable, guards estrictos,
headers y códigos de error. Después implementar el mínimo contrato.

**Acceptance:** no se acepta un string ilimitado, email inválido, pares de
documento incompletos, `revision` no entera ni parámetros fuera de rango.

### Tarea 3 — Atomicidad e idempotencia

**Modelo:** GPT-5.6 Luna mediante OpenCode Go.

**Archivos:**

- `apps/api-worker/src/turso.ts`
- `apps/api-worker/src/turso-executor.ts`
- `apps/api-worker/src/idempotency.ts` (nuevo)
- tests unitarios correspondientes

**Primero tests rojos:** commit atómico, rollback al fallar auditoría, replay
idéntico y conflicto por hash distinto. Después adaptar Turso y SQLite de test.

**Acceptance:** una escritura no puede quedar parcialmente confirmada.

### Tarea 4 — Repositorio Clientes

**Modelo:** GPT-5.6 Luna mediante OpenCode Go.

**Archivos:**

- `apps/api-worker/src/customer-repository.ts`
- `apps/api-worker/src/customer-repository.test.ts`

**Primero tests rojos:** búsqueda normalizada, paginación, campos proyectados,
PATCH que incrementa revisión, 404 vs conflicto y archivo excluido de list/get.

**Acceptance:** create/update/archive auditan dentro de la misma transacción.

### Tarea 5 — Notas y migración

**Modelo:** GPT-5.6 Luna mediante OpenCode Go.

**Archivos:**

- `apps/api-worker/turso/migrations/0007_customer_notes.sql`
- `apps/api-worker/src/customer-note-repository.ts` (nuevo)
- `apps/api-worker/src/customer-note-repository.test.ts` (nuevo)
- `apps/api-worker/src/migrate.ts` solo si el runner lo exige

**Primero tests rojos:** migración idempotente, orden cronológico, alta,
edición/importancia, revisión optimista y cliente archivado/no existente.

### Tarea 6 — Rutas Worker

**Modelo:** GPT-5.6 Luna mediante OpenCode Go.

**Archivos:**

- `apps/api-worker/src/index.ts`
- `apps/api-worker/src/index.test.ts`

**Primero tests rojos:** 401/400/404/405/409/428/503; URL malformada; GET con
query; POST/PATCH/DELETE idempotentes; notas; ETag/If-Match.

**Acceptance:** no hay SQL/PII en errores y todas las rutas requieren Access.

### Tarea 7 — Revisión del lote servidor

**Modelo:** GPT-5.6 Luna nativo con razonamiento `max`, solo revisión.

- Revisar el diff completo de las tareas 2–6 y sus pruebas.
- Priorizar atomicidad, idempotencia, validación, PII, errores y compatibilidad
  Turso/SQLite.
- Entregar hallazgos accionables por severidad; Luna de OpenCode Go corrige el
  mismo lote.
- No reimplementar el corte salvo escalamiento explícito del agente principal.

### Tarea 8 — Cliente API y estado React

**Modelo:** GPT-5.6 Luna mediante OpenCode Go.

**Archivos:**

- `apps/admin-ui/src/features/customers/customers-api.ts`
- `apps/admin-ui/src/features/customers/useCustomers.ts`
- helpers/test puros nuevos dentro de la feature

**Primero tests rojos:** serialización de filtros, extracción de ETag, manejo
tipado de errores, clave idempotente estable durante retry y actualización de
estado después de PATCH/DELETE/nota.

### Tarea 9 — UI Clientes responsive

**Modelo:** GPT-5.6 Luna mediante OpenCode Go.

**Archivos permitidos:**

- `apps/admin-ui/src/features/customers/CustomersPage.tsx`
- `apps/admin-ui/src/features/customers/CustomerQuickCreate.tsx`
- `apps/admin-ui/src/features/customers/CustomerDetailPage.tsx`
- CSS de la feature
- primitivas UI solo si el contrato visual aprobado lo requiere

**Implementación cerrada:**

- búsqueda con debounce y estado visible;
- alta rápida que vuelve al contexto;
- edición en panel/modal compacto;
- confirmación de archivo con foco seguro;
- notas cronológicas e importante sin rojo;
- WhatsApp `wa.me` y correo `mailto:` reales u ocultos si falta dato;
- loading skeleton, error con Reintentar y empty con CTA;
- valores comerciales desconocidos como `Sin datos`, nunca cero falso;
- tabs dependientes identificados como no disponibles hasta F5, sin botones
  inertes;
- nombres accesibles, paneles de tabs válidos, focus trap/restauración;
- 393x852 sin scroll horizontal, tabs cortados ni acciones desalineadas.

### Tarea 10 — Revisión integrada

**Modelo:** GPT-5.6 Luna nativo con razonamiento `max`, solo revisión.

- Revisar el corte servidor + cliente completo contra este plan.
- Revisar seguridad, errores, estados de datos y coherencia funcional.
- Revisar visualmente 393x852, 768x1024 y 1440x900 con navegador/visión.
- Entregar correcciones concretas para Luna de OpenCode Go; no duplicar la
  revisión previa del mismo gate.

### Tarea 11 — Correcciones y cierre

**Implementación:** GPT-5.6 Luna mediante OpenCode Go.

**Aceptación:** agente principal.

- Revisar contrato y seguridad contra `SPECS.md`.
- Aplicar únicamente los hallazgos aceptados de Luna nativo `max`.
- Revalidar visualmente 393x852, 768x1024 y 1440x900 con navegador.
- Probar teclado, foco, errores, reintentos y confirmaciones.
- Ejecutar `pnpm.cmd check`.
- Hacer smoke local SPA -> Worker -> executor de test.
- Preparar, sin ejecutar, despliegue/migración staging y rollback.

## 5. Gate de staging separado

Solo después de aprobación específica:

1. backup/export de Turso staging;
2. aplicar `0007` con el runner versionado;
3. desplegar el mismo commit del Worker/UI;
4. Access OTP: crear cliente ficticio, recargar, buscar, editar, forzar conflicto
   de revisión, crear/marcar nota y archivar;
5. duplicar una petición con la misma idempotency key y comprobar una sola fila;
6. revisar logs sin PII;
7. documentar conteos y versión desplegada.

No tocar producción, web pública, Supabase ni R2.

## 6. Rollback

- **Código:** redeploy del checkpoint anterior.
- **Migración:** `0007` es aditiva; no borrar la tabla en incidente. El código
  anterior la ignora.
- **Datos de smoke:** archivar únicamente fixtures identificadas del smoke; no
  ejecutar borrados masivos.
- **Idempotencia:** conservar registros para diagnóstico/expiración posterior;
  no vaciar la tabla durante rollback.
- **UI:** al fallar una operación, mantener el formulario y ofrecer reintento;
  nunca asumir éxito optimista sin respuesta confirmada.

## 7. Definición de terminado de F3-A Core

- `pnpm.cmd check` verde desde el checkpoint reproducible.
- Búsqueda, alta, detalle, edición, archivo y notas persisten en Turso staging.
- Revisión optimista e idempotencia tienen pruebas locales y smoke remoto.
- No hay cifras comerciales inventadas.
- Todos los controles visibles funcionan o no se muestran.
- 393, 768 y 1440 están verificados visualmente y por teclado.
- Web pública, Supabase, R2 y producción permanecen intactos.
- Evidencia fechada y `ROADMAP.md` se actualizan después del smoke, no antes.

## 8. Fuera de alcance

- pedidos, cotizaciones, pagos y sus agregados;
- campañas, informes o dashboard real;
- categorías/productos/R2;
- restaurar clientes o borrar notas;
- unicidad/matching automático de documentos;
- roles adicionales;
- migración de datos reales;
- commit, push, deploy o cambios de cuenta sin aprobación específica.
