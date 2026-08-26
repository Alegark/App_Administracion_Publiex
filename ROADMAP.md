# ROADMAP — Publiex Administrativo V1 online

> Última revisión: 2026-08-26, después de revisar con Sol medium y publicar
> F5-B2c de UI de Pagos en la rama de integración.
> Decisión vigente: Workers Static Assets + Worker/API en el mismo origen,
> Turso Cloud como base única y Cloudflare R2 para archivos. El scaffold local-first queda congelado. La web y
> Supabase no se retiran hasta tener el reemplazo completo, validado y aprobado.

## Reglas de ejecución

- [ ] Leer `AGENTS.md`, `README.md`, las secciones relevantes de `SPECS.md` y
  `STYLE.md` antes de actuar.
- [ ] Trabajar por cortes verticales pequeños: contrato → esquema → API → UI →
  tests → verificación.
- [ ] Presentar cambio, impacto, alternativas, riesgos, verificación y rollback
  antes de cualquier implementación o modificación externa.
- [ ] No extender una aprobación a datos, infraestructura, commits, pushes,
  despliegues o decisiones adyacentes.
- [ ] No continuar tareas históricas de SQLite/Tauri/LAN/sync local.
- [ ] Mantener Supabase y la web actual intactos como rollback hasta el cutover.
- [ ] Mantener staging y producción separados desde el primer recurso.
- [ ] No exponer secretos de Turso/R2 al navegador.
- [ ] Usar `TODO/DECISION` cuando una respuesta cambie seguridad, datos o alcance.
- [ ] Mantener responsive móvil/escritorio como gate de cada corte.

## Cómo interpretar el avance

- Una pantalla visible con fixtures se marca **Prototipo**, no completada.
- **Parcial** significa que alguna interacción local funciona, pero faltan
  persistencia, validación server-side, estados o integración completa.
- **Operativo** exige contrato, esquema, Worker/API, Turso/R2 cuando aplique,
  UI, tests y verificación manual móvil/escritorio.
- Un botón sin efecto, un toast de demo o un cambio que se pierde al recargar
  cuenta como **Ausente**.
- Los gates de fase solo se marcan al verificar el flujo extremo a extremo; no
  se infieren de la apariencia del prototipo.

## Estado vigente y siguiente corte

Separar siempre **local** de **staging**: la rama de integración contiene el
corte F5-B2c verificado, pero su presencia no demuestra que el Worker remoto
ejecute esa versión. Staging y producción siguen sin cambios.

- [x] Traspaso de implementación preparado para OMP: DeepSeek V4 Pro orquesta y
  revisa; `publiex-implementer` ejecuta con Ox Alpha Free en aislamiento, con
  concurrencia máxima 2 solo para archivos y cortes independientes. OMP no está
  autorizado para commit, push, deploy, infraestructura, secretos ni web pública;
  Codex conserva integración final y despliegues aprobados.

- [x] Worker de staging desplegado con Static Assets y protegido por Access OTP.
- [x] Staging actualizado al commit exacto `5ec1d46` el 2026-08-25; versión
  Worker `ed5a5d92-dd86-497b-ae0a-4eb2d852ef7e`. La migración `0014_orders` y
  el smoke autenticado confirmaron alta, edición, recarga, estados, corte,
  conflicto optimista y conversión Cotización → Pedido. Evidencia en
  `docs/verification/2026-08-25-f5b1d-orders-staging.md`.
- [x] Shell y módulos visuales recorridos en escritorio y viewport 393x852.
- [x] Último pipeline completo: `pnpm.cmd check` del 2026-08-23, ejecutado en
  local después de F5-B1c, con 341 tests, lint, formato, typecheck, builds,
  Wrangler dry-run, escaneo del bundle y verificación de estructura aprobados.
  Lint conserva únicamente el warning preexistente no bloqueante de Fast
  Refresh en `CustomerDetailPage.tsx`.
- [x] Estado local de F3-A del 2026-08-20: 21 paths de estructura, 13 tests de
  contrato, 4 de dominio, 17 de UI, 81 de admin-ui y 48 del Worker; total 163.
- [x] Smoke visual local directo en 1440x900 y 393x852: Clientes carga el
  estado no autenticado sin overflow; el modal móvil queda dentro del viewport,
  con teléfono/WhatsApp unificado, switch y dirección opcional.
- [x] Smoke autenticado de creación, recarga, detalle, edición, búsqueda,
  WhatsApp y archivo completado en staging con datos ficticios; ver
  `docs/verification/2026-08-22-f3a-customers-write-smoke.md`.
- [x] QA detallado y faltantes registrados en
  `docs/verification/2026-08-15-qa-walkthrough.md`.
- [x] Acceso no autenticado a `/api/v1/session`, `/api/v1/control` y
  `/api/v1/health` devuelve `302` al login de Access (deny-by-default),
  verificado 2026-08-15.
- [x] Sesión OTP autenticada y lectura Clientes → Worker → Turso documentadas en
  `docs/verification/2026-08-15-f2a-auth-smoke-close.md` el 2026-08-16.
- [ ] Respuesta autenticada de `/api/v1/control` documentada explícitamente.
- [x] Turso staging aprovisionado y enlazado al Worker (base + migraciones +
  secretos). R2 staging sigue pendiente de su fase.
- [x] Local contiene las migraciones base y notas de clientes, repositorio/API
  para buscar, listar, obtener, crear, editar, archivar e idempotencia, y las
  pruebas del corte servidor F3-A.
- [x] Cliente API/UI local integrado para lista, alta, ficha, edición, búsqueda,
  archivo, notas y acción manual de WhatsApp. La corrección final evita publicar
  cargas o guardados de notas obsoletos al cambiar de cliente/pestaña o desmontar.
  Evidencia en `docs/verification/2026-08-17-f3a-customer-contact-local.md` y
  `docs/verification/2026-08-20-f3a-search-archive-notes-local.md`.
- [x] Verificación enfocada final del 2026-08-20: 17/17 tests de notas,
  `@publiex/admin-ui` typecheck y revisión única del diff aprobados.
- [x] Corte local F3-B.2a verificado el 2026-08-21: contrato de productos,
  normalización de slug, migración aditiva `0010_products`, repositorio
  transaccional con revisión optimista/auditoría y tests de variantes/ofertas.
  Pasan 16/16 tests de `@publiex/api-contract`, 58/58 tests de
  `@publiex/api-worker`, lint, formato, typecheck, verificación de estructura y
  build con Wrangler dry-run. Evidencia en
  `docs/verification/2026-08-21-f3b2a-products-contract-repository.md`.
- [x] Corte local F3-B.2b verificado el 2026-08-21: listado compacto y paginado,
  rutas protegidas de lista/detalle/alta/edición, `ETag`/`If-Match`,
  idempotencia, errores seguros y cliente API tipado. Pasan 17 tests de
  contrato, 64 del Worker y 86 de Admin UI; la revisión Luna `max` aprobó
  especificación y calidad después de una corrección dirigida. Evidencia en
  `docs/verification/2026-08-21-f3b2b-products-api-client.md`.
- [x] Corte local F3-B.2c (T2) verificado el 2026-08-22: filtros
  Todos/En web/Solo interno/Por encargo resueltos server-side mediante el nuevo
  `ProductListQuery.web_availability` (`made_to_order`/`available`), switch
  "Mostrar en web" por fila con `updateProduct` + `If-Match`/`Idempotency-Key`,
  manejo de `409 REVISION_CONFLICT` con recarga, toasts de éxito/error y
  disponibilidad pública (`null`/`0` → "Por encargo", `>0` → "N disponibles").
  Pasan 17 tests de contrato, 65 del Worker, 115 de Admin UI, 4 de dominio y
  17 de UI (218 en total) con `pnpm check` en verde. La revisión única corrigió
  un error de sintaxis en el test de publicación y precisó el chequeo de
  `REVISION_CONFLICT` por código. Evidencia en
  `docs/verification/2026-08-22-f3b2c-products-list-publish.md` y decisión en
  `docs/decisions/2026-08-22-product-web-availability.md`. El switch
  independiente `is_active` quedó integrado en el corte local F3-B.2d; el
  smoke autenticado quedó cerrado posteriormente en la evidencia de F3-B.2.
- [x] Corte local F3-B.2d verificado el 2026-08-22: editor de producto en modos
  alta/edición/detalle, variantes, medidas, precio exacto y cero gratuito,
  tiempos de entrega, disponibilidad, ofertas, estados activo/web, navegación
  global y recuperación de conflictos de revisión. La revisión Luna `max`
  devolvió cinco correcciones al mismo implementador y las aprobó después de
  revalidarlas. Pasan 127 tests de Admin UI y 232 en el pipeline completo; el
  editor abre sin overflow en 1440x900 y 393x852. Evidencia en
  `docs/verification/2026-08-22-f3b2d-product-editor.md`.
- [x] Complemento local de F3-B.2d verificado el 2026-08-22: `keywords`
  normalizados y ordenados dentro de la migración consolidada
  `0010_products`, contrato,
  repositorio transaccional, Worker y editor. PATCH omitido conserva; arreglo
  vacío elimina; duplicados normalizados se rechazan. Rollback parcial e
  idempotencia PATCH quedaron probados y aprobados por el mismo revisor Luna
  `max`. Evidencia en
  `docs/verification/2026-08-22-f3b2d-product-keywords.md`. Su uso en búsqueda
  pública/SEO sigue como decisión separada y no fue inventado en este corte.
- [x] Corte local F3-B.1 verificado el 2026-08-20: migración `0009_categories`,
  contrato, repositorio, rutas protegidas, cliente API y pestaña responsive de
  Categorías; 2 tests de contrato, 2 de Worker, 2 de cliente API y 1 de UI.
  El navegador local mostró el estado de sesión no validada y comunicó el error
  de API sin datos ficticios ni bypass de Access.
- [x] Presentación de Productos restaurada como cuadrícula de tarjetas y
  desplegada en staging el 2026-08-22 (Worker
  `14eab341-a637-455d-8dd6-2b2612b776c3`). La lectura autenticada mostró dos
  productos reales de staging con `Gratis`, variantes, estado, publicación,
  switches y acciones, sin semántica de tabla. Pasan 128 tests de Admin UI y
  232 en el pipeline completo. Escritorio fue inspeccionado visualmente; el
  viewport 393 px quedó cubierto por CSS, tests y revisión Luna `max`, pero no
  se obtuvo captura autenticada móvil porque la sesión externa no expuso cambio
  programático de viewport. Evidencia en
  `docs/verification/2026-08-22-f3b2-products-grid-staging.md`.
- [x] Smoke autenticado de escritura básica de Productos completado en staging
  el 2026-08-22: alta ficticia, detalle, edición, precio exacto, keywords, días
  de entrega, disponibilidad, recarga y estados Activo/Web persistieron en
  Turso. El smoke descubrió que una tarjeta permanecía en el filtro `En web`
  después de ocultarla; se corrigió con TDD, revisión Luna `max`, 236 tests y
  despliegue `f61ed8f8-1ed5-4ac9-abe8-222bda6abd47`. La repetición autenticada
  dejó el filtro en cero y el registro de prueba inactivo/solo interno. Evidencia
  en `docs/verification/2026-08-22-f3b2-products-write-smoke.md`.
- [x] Smoke autenticado avanzado de Productos completado en staging el
  2026-08-22 sobre el mismo registro ficticio: una variante activa con precio,
  medidas, grosor y color; una oferta activa por cantidad; persistencia tras
  recarga; y conflicto de revisión controlado con dos editores. La segunda
  edición obsoleta recibió el aviso de conflicto, recargó la revisión vigente y
  no sobrescribió los datos recientes. La nota temporal se restauró y el
  producto permanece inactivo/solo interno. Evidencia en
  `docs/verification/2026-08-22-f3b2-products-write-smoke.md`.
- [x] Productos está desplegado y verificado en staging con sesión autenticada:
  CRUD, recarga, activo/web, variante, oferta y conflicto de revisión.
- [x] Clientes está desplegado y verificado en staging con sesión autenticada:
  alta ficticia con correo, teléfono/WhatsApp y dirección; recarga, detalle,
  edición, búsqueda por correo, apertura de WhatsApp sin enviar mensajes y
  archivo. Tras recargar, el registro archivado no aparece en la lista activa ni
  en búsqueda. Evidencia en
  `docs/verification/2026-08-22-f3a-customers-write-smoke.md`.
- [ ] TODO/DECISION: definir un contrato compatible para errores de validación
  por campo y regla. Hoy el Worker conserva mensajes seguros y genéricos; no
  exponer SQL, PII ni detalles internos al enriquecerlos.

- [x] Corte local F5-B2a verificado el 2026-08-26: contratos y validadores
  estrictos de pagos, migraciones aditivas `0015_payments` y
  `0016_business_events_payment`, repositorio transaccional con pagos USD/VES,
  snapshot de tasa, saldo entero, idempotencia, auditoría y eventos. Pasan
  14 pruebas nuevas y 355 en el pipeline completo; formato, typecheck, build,
  estructura y escaneo de bundle quedan en verde. El warning de lint restante
  es preexistente en `CustomerDetailPage.tsx`. Evidencia en
  `docs/payments-f5b2a/F5-B2a-results.md`; diff en
  `docs/payments-f5b2a/F5-B2a-diff.md`.

- [x] Corte local F5-B2b verificado el 2026-08-26: rutas HTTP privadas de
  métodos activos, listado por pedido, snapshot de saldo y alta idempotente de
  pagos; cliente API tipado, `request_id`, `ETag` y allowlist de errores seguros.
  Pasan 20 pruebas del Worker, 5 del cliente API y 366 en el pipeline completo;
  lint, formato, typecheck, estructura, build con Wrangler dry-run y escaneo de
  bundle quedan en verde. No incluye UI, recibo, PDF ni despliegue. Evidencia en
  `docs/payments-f5b2b/F5-B2b-results.md`; diff en
  `docs/payments-f5b2b/F5-B2b-diff.md`.

- [x] Corte local F5-B2c verificado el 2026-08-26: integración de métodos,
  pagos por pedido y saldo en el detalle; panel responsive, registro USD/VES con
  tasa y dos decimales, idempotencia, errores seguros y estados de carga,
  reintento, vacío y sin métodos. La conversión VES conserva escala y residuo,
  y el listbox mantiene foco y cierre accesible. Pasan 6 pruebas UI nuevas;
  el pipeline completo suma 374 (188 admin-ui y 137 api-worker), con lint,
  formato, typecheck, estructura, build con Wrangler dry-run, preview HTTP y
  escaneo de bundle en verde. `PaymentsPage` global conserva fixtures porque
  todavía no existe su endpoint de listado.
  Evidencia en `docs/payments-f5b2c/F5-B2c-results.md`; diff en
  `docs/payments-f5b2c/F5-B2c-diff.md`.

**Siguiente corte propuesto:** F5-B2d, endpoint privado de listado global de
Pagos y reemplazo de los fixtures de `PaymentsPage` con filtros, paginación,
estados y responsive compartidos. Recibo, PDF, R2 y despliegue siguen fuera del
corte. F4-A2 continúa separado y bloqueado por la reconciliación aditiva del
drift remoto de `0011_product_media.sql` y una aprobación específica de
infraestructura R2.

- [x] F5-A1a verificado localmente: núcleo monetario exacto en USD, precio cero
  válido, descuentos de cantidad/línea capados, descuento general por mayor
  resto, IVA opcional limitado a `0..10000` basis points e invariantes de
  overflow. El pipeline completo pasa 283 pruebas y la revisión Luna `max`
  aprobó las correcciones. Evidencia en
  `docs/verification/2026-08-22-f5a1a-quote-money-core.md`.
- [x] F5-A1b verificado localmente: migración `0013_quotes`, secuencia humana
  transaccional, snapshots, repositorio idempotente, revisión optimista,
  auditoría, eventos y estados `open|converted|closed`. Los descuentos de
  catálogo se resuelven server-side y productos/variantes deben estar activos.
  Pasan 102 pruebas del Worker y 295 en el pipeline completo; Luna `max` aprobó
  cuatro correcciones dirigidas. Evidencia en
  `docs/verification/2026-08-22-f5a1b-quote-repository.md`.
- [x] F5-A1c verificado localmente: contrato, validadores, rutas privadas y
  cliente TypeScript para lista, detalle, alta, edición, cierre y reapertura;
  `ETag`/`If-Match`, idempotencia y errores seguros. El pipeline completo pasa
  302 pruebas y Luna `max` aprobó tres correcciones dirigidas. Evidencia en
  `docs/verification/2026-08-22-f5a1c-quote-api-client.md`.
- [x] F5-A1d verificado localmente: lista, detalle y editor responsive para
  alta/edición, cierre y reapertura sobre el cliente privado; estados de carga,
  error, vacío, hidratación y conflicto conservan el borrador. El pipeline pasa
  314 pruebas y Luna `max` aprobó cuatro correcciones dirigidas. Evidencia en
  `docs/verification/2026-08-22-f5a1d-quotes-ui.md`.
- [x] F5-A1e desplegado y verificado en staging: migración `0013`, lista, alta,
  recarga, detalle, edición, cierre, reapertura y conflicto optimista con dos
  editores. La cotización ficticia `00001` conserva USD 21.00 y revisión 5; el
  intento obsoleto no sobrescribió la versión ganadora. Worker vigente:
  `ff11f722-bd7a-4a1e-b2c4-1c4d8c72835a`. Evidencia en
  `docs/verification/2026-08-22-f5a1e-quotes-staging.md`.
- [x] F5-A1f verificado localmente: el editor conserva un único landmark
  principal; el cierre usa diálogo modal con Escape, foco inicial y restauración
  al cancelar o confirmar; `Gratis` queda reservado a precios cero y los
  importes de resumen muestran `$0.00`. Las pruebas montadas usan `happy-dom`
  solo en desarrollo. Luna `max` aprobó el diff final y la verificación
  responsive no mostró overflow en 1440x900 ni 393x852. Evidencia en
  `docs/verification/2026-08-22-f5a1f-quotes-accessibility.md`.
- [x] F5-A1f desplegado en staging mediante el commit exacto `833958e`. La
  sesión autenticada cargó la cotización real de smoke y Categorías permitió
  leer, crear, editar, recargar y desactivar una categoría ficticia. Versión
  Worker `ae19d4f4-50d6-4720-b164-2ed661bc04e8`; evidencia en
  `docs/verification/2026-08-23-f5a1f-categories-staging.md`.
- [x] F5-B1a verificado localmente: migración aditiva `0014_orders`, secuencia
  humana, snapshots, repositorio transaccional, revisión optimista, auditoría,
  eventos, saldos y estados `pending|done|delivered`. `cut_requested` solo puede
  permanecer activo en `pending`; marcar Hecho o Entregado lo limpia. La
  conversión Cotización → Pedido es atómica e idempotente incluso ante carreras
  concurrentes y no reescribe snapshots. El pipeline completo pasa 326 pruebas
  y Luna `max` aprobó la corrección final. Evidencia en
  `docs/verification/2026-08-23-f5b1a-order-repository.md`.
- [x] F5-B1b verificado localmente: contratos y validadores estrictos, rutas
  privadas de lista, detalle, alta, edición, estado, `cut_requested` y
  conversión desde Cotizaciones, además del cliente TypeScript. Conserva
  `ETag`/`If-Match`, `Idempotency-Key`, IDs codificados, errores seguros y
  envelopes validados. El pipeline completo pasa 332 pruebas y Luna `max`
  aprobó el diff después de corregir el rechazo de arrays en el cuerpo vacío de
  conversión. Evidencia en
  `docs/verification/2026-08-23-f5b1b-order-api-client.md`.
- [x] F5-B1c verificado localmente: lista, detalle y editor responsive consumen
  la API persistente de Pedidos; cubren carga/error/vacío, alta, edición,
  estados, `cut_requested`, conflicto de revisión y conversión desde
  Cotizaciones. Precio cero se presenta `Gratis`, cantidades inválidas no se
  envían y los guards asíncronos funcionan bajo React Strict Mode. El pipeline
  completo pasa 341 pruebas y Luna `max` aprobó el diff final. Evidencia en
  `docs/verification/2026-08-23-f5b1c-orders-ui.md`.
- [ ] TODO/DECISION F4: reconciliar el checksum y la forma remota preexistente de
  `0011_product_media.sql` antes de PRO-03/R2. No reescribir la migración
  aplicada; proponer una migración aditiva después de inventariar ambos lados.
  La consulta de solo lectura del 2026-08-23 confirmó además que R2 no está
  habilitado en la cuenta personal de staging (`10042`); no se creó ni activó
  ningún recurso.

- [x] MKT-A1d desplegado y verificado en staging: migración `0012`, lista, alta,
  edición, selección manual, conteo y conflicto de revisión. El smoke detectó y
  corrigió la normalización de filas transaccionales del adaptador Turso; la
  versión de cierre de ese corte fue `1508d255-ee5b-4c72-8386-28951630da54`.
  Evidencia en
  `docs/verification/2026-08-22-mkt-a1d-marketing-staging.md`. Proveedor, envío
  y métricas permanecen fuera de alcance.

## Fase 0 — Evidencia y cambio de arquitectura

- [x] Auditar web actual, rama activa, repositorio, Supabase y storage.
- [x] Perfilar XLSX y documentar el modelo de catálogo.
- [x] Crear snapshot de datos y SQLite de staging como evidencia reversible.
- [x] Comparar drift XLSX vs snapshot actual.
- [x] Aprobar Cloudflare R2 para imágenes y banners.
- [x] Aprobar aplicación web online y retirar SQLite/local-first del objetivo V1.
- [x] Aprobar cuenta personal para staging y cuenta empresarial para producción.
- [x] Actualizar documentación raíz y registrar ADR del cambio.
- [x] Entregar propuesta del spike online en
  `docs/spikes/online-platform-architecture.md`.
- [ ] Incorporar de forma controlada logos, PDF y assets de referencia al repo.
- [ ] Verificar flujos actuales de WhatsApp, PDF, uploads y analítica como
  baseline antes de reemplazarlos.

Gate:

- [x] La arquitectura objetivo es única; el estado mutable vive en este roadmap.
- [x] La web/Supabase actuales permanecen sin modificaciones.
- [x] La evidencia histórica está marcada como sustituida, no eliminada.

## Fase 1 — Spike de plataforma online

### Estructura y reutilización

- [x] Inventariar componentes y lógica reutilizable del prototipo administrativo.
- [x] Inventariar frontend/API reutilizables de `CatalogoPubliex`.
- [x] Proponer si se mantienen repositorios coordinados o se crea una estructura
  web compartida; no mover código todavía.
- [x] Definir módulos server-side para dinero, estados, secuencias, snapshots y
  auditoría.

### Cloudflare

- [x] Aprobar Workers Static Assets como runtime del administrativo.
- [x] Diseñar Worker/API, rutas, bindings, límites de CPU y observabilidad.
- [x] Definir configuración reproducible de `staging` y `production`.
- [x] Definir nombres de proyectos, buckets y variables sin crear recursos.
- [x] Definir Web Analytics, Workers Logs y eventos comerciales propios.

### Seguridad

- [x] Aprobar e implementar Cloudflare Access OTP como login V1 en staging.
- [x] Definir rol V1, expiración/revocación mediante Access y controles de origen.
- [x] Definir rate limiting, validación, auditoría y política de mismo origen.
- [x] Definir carga mediada por Worker y alternativa firmada sin credenciales.
- [x] Definir tratamiento de PII, logs y datos de staging.

### Turso y backups

- [x] Aprobar y aprovisionar Turso Cloud remoto con
  `@tursodatabase/serverless` en staging.
- [x] Adaptar el modelo normalizado a Turso como fuente completa, no subset.
- [x] Definir concurrencia/revisión optimista, transacciones e idempotencia.
- [x] Definir PITR, exports y recuperación aislada de Turso.
- [x] Definir exportación de metadatos y manifest de R2 para recuperación.

Gate:

- [x] Existe una propuesta exacta con costes, límites, seguridad y rollback.
- [x] El dueño aprueba por separado el primer corte de implementación.

## Fase 2 — Fundaciones reproducibles de staging

- [x] Ajustar el scaffold al runtime web aprobado sin borrar el histórico.
- [x] Configurar lint, formato, typecheck, tests y build reproducible.
- [x] Crear configuración base versionada sin secretos en Git; Turso staging ya
  está aprovisionado y R2 permanece pendiente de su fase.
- [x] Implementar `/api/v1/health` y conexión frontend → Worker.
- [x] Completar smoke ejecutado frontend → Worker (`health` y SPA HTTP 200).
- [x] Implementar autenticación/sesión mínima y una ruta privada de control.
- [x] Implementar acceso Turso exclusivamente desde Worker.
- [ ] Añadir observabilidad sin PII y manejo uniforme de errores.
- [x] Desplegar staging mediante Wrangler tras aprobación específica.

Gate:

- [ ] Staging funciona en cuenta personal y no contiene datos reales.
- [x] El bundle del navegador no contiene tokens Turso/R2 según
  `scan:bundle` del 2026-08-15.
- [x] Una lectura autorizada atraviesa UI → Worker → Turso de staging.
- [ ] Una escritura de negocio ficticia atraviesa UI → Worker → Turso y se
  conserva después de recargar.
- [ ] Móvil y escritorio pasan smoke test.

## Fase 3 — Datos operativos y catálogo

- [ ] Completar migraciones Turso versionadas: existen `0001..0010`, incluidos
  fundamentos, clientes, notas, disponibilidad WhatsApp, categorías y productos;
  faltan empresa y el resto del dominio.
- [ ] Completar UUID, revisión optimista, soft-delete y timestamps de forma
  transversal: el CRUD servidor de clientes y la UI de contacto, búsqueda,
  archivo y notas están localmente implementados; faltan verificación integrada,
  staging y cobertura del resto del dominio.
- [ ] Implementar dinero entero, tasas y redondeo aprobados.
- [ ] Completar clientes persona/empresa: lista, alta, ficha, edición, búsqueda,
  archivo, notas y contacto están verificados en staging; faltan métricas y tabs
  comerciales persistidos, que se cierran con sus módulos.
- [ ] Implementar categorías, productos, variantes, keywords y descuentos.
  Categorías (F3-B.1) ya tiene CRUD local protegido, desactivación con revisión
  optimista y UI; faltan smoke autenticado/staging y relaciones con productos.
- [ ] Separar `activo` de `is_web_visible`.
- [ ] Preservar `0` como `Gratis` y `stockQuantity` como disponibilidad simple.
- [ ] Implementar pickers reutilizables y estados responsive completos.

Gate:

- [x] Clientes y productos se crean, editan, archivan/desactivan y encuentran en
  Turso staging mediante el Worker autenticado.
- [ ] Los cálculos no usan floats y pasan tests conocidos.
- [ ] Con Internet caído, la UI comunica indisponibilidad sin afirmar guardado.

## Fase 4 — R2, imágenes y banners

- [ ] Crear esquema de metadatos para objetos, posición, portada y borrado.
- [ ] Definir rutas `products/`, `banners/` y `documents/`.
- [ ] Implementar optimización de imagen y límites de formato/tamaño.
- [ ] Implementar carga segura, checksum, reordenamiento, portada y eliminación.
- [ ] Implementar gestión de banners desde el administrativo.
- [ ] Crear manifest reproducible de objetos y reporte de faltantes.
- [ ] Probar un lote pequeño; autorizar después la migración masiva.

Gate:

- [ ] Ningún archivo se almacena Base64/BLOB en Turso.
- [ ] Conteos, bytes y SHA-256 coinciden entre origen y R2.
- [ ] Una IA menor puede ejecutar el lote mediante script sin tomar decisiones.

## Fase 5 — Cotizaciones, pedidos, pagos y documentos

- [ ] Implementar snapshots históricos completos.
- [ ] Implementar cotizaciones, personalizados y conversión a pedido.
- [ ] Implementar estados de pedido y `cut_requested` como flag independiente.
- [ ] Implementar pagos multimoneda, saldo y tasa histórica.
- [ ] Implementar secuencias e idempotencia seguras en entorno online.
- [ ] Implementar presupuesto y recibo con preview y PDF.
- [ ] Permitir elegir imagen del producto/R2 o archivo autorizado para presupuesto.
- [ ] Verificar todos los flujos en escritorio y móvil.

Gate:

- [ ] Quote → order → payment → done → delivered conserva trazabilidad.
- [ ] Cambiar catálogo/tasa no altera documentos históricos.
- [ ] PDF y recibo respetan logo, columnas y paginación aprobados.

## Fase 6 — Dashboard, informes, marketing y analítica

- [ ] Implementar dashboard operativo y métricas verificables.
- [ ] Implementar informes de ventas, productos, clientes y pagos.
- [ ] Implementar campañas, destinatarios, respuesta y compra atribuida.
- [ ] Integrar Cloudflare Web Analytics para visitas y rendimiento.
- [ ] Instrumentar eventos comerciales propios en Turso sin PII innecesaria.
- [ ] Implementar email con consentimiento, baja, rebotes y reintentos.
- [ ] Implementar exportes PDF/XLSX/CSV según corresponda.

Gate:

- [ ] Cada métrica coincide con consultas de control.
- [ ] Visitas técnicas y conversiones comerciales están diferenciadas.
- [ ] Ninguna campaña se envía sin confirmar destinatarios.

## Fase 7 — Migración ensayada y producción empresarial

- [ ] Generar backup completo de Supabase y manifest de Storage.
- [ ] Transformar Supabase → Turso staging con reporte de excepciones.
- [ ] Copiar Storage → R2 staging y verificar checksums.
- [ ] Comparar catálogo, tasa, banners, carrito, WhatsApp, PDF y analítica.
- [ ] Crear cuenta/recursos de producción únicamente tras aprobación.
- [ ] Recrear secretos; nunca copiarlos desde staging o Git.
- [ ] Migrar Turso y R2 a producción mediante scripts repetibles.
- [ ] Vincular la integración Git de producción y configurar el dominio.
- [ ] Ejecutar smoke, seguridad, responsive, carga y restauración.
- [ ] Conservar Supabase/Vercel como rollback durante el período acordado.
- [ ] Retirar producción anterior solo con aprobación final separada.

Gate:

- [ ] Conteos, integridad, bytes y checksums coinciden.
- [ ] Producción pertenece a la cuenta empresarial, no a la personal.
- [ ] DNS/SSL y rollback fueron ensayados.
- [ ] Existen backups y restauración demostrada.

## Fase 8 — Hardening y entrega

- [ ] Auditar autenticación, autorización, rate limiting, secretos y PII.
- [ ] Verificar límites gratuitos y alertas de consumo.
- [ ] Probar fallos de Cloudflare, Turso y R2 con mensajes accionables.
- [ ] Verificar accesibilidad, móvil, tablet y escritorio.
- [ ] Documentar deploy, rollback, backup, restauración y rotación de secretos.
- [ ] Entregar operación sin depender del agente que la construyó.

## Matriz obligatoria de pantallas y flujos

Esta matriz evita confundir presencia visual con implementación. Los IDs y el
detalle de campos/estados están en `docs/design/UI_UX_BLUEPRINT.md`. Todo corte
debe cubrir desktop, tablet y móvil 393 px, además de loading, vacío, error, sin
conexión, validación, éxito y permisos cuando correspondan.

| Módulo | Cobertura obligatoria | Estado comprobado | Definición de terminado |
|---|---|---|---|
| Shell y acceso | AUTH-01 a AUTH-03, navegación, moneda, búsqueda global, cerrar sesión | Parcial: Access protege staging; indicador local y búsqueda sin resultados | Sesión validada por Worker, bloqueo real, cierre/revocación y búsqueda agrupada funcional |
| Inicio | DASH-01, alertas, ventas, cobros, pedidos, actividad y accesos rápidos | Prototipo con navegación local | Métricas consultadas en Turso, alertas explicables y acciones con destino real |
| Clientes | CUS-01 a CUS-09: lista, alta rápida, ficha, resumen, pedidos, cotizaciones, pagos, datos y notas | CRUD, búsqueda, archivo, contacto y recarga verificados en staging; tabs comerciales siguen vacíos/mock | CRUD/archivo/búsqueda persistidos, cálculos server-side y todos los tabs operativos |
| Categorías | CAT-01: listar, crear, editar, ordenar/desactivar | CRUD protegido, slug derivado, edición, desactivación y UI responsive verificados en staging | CRUD Turso operativo, protección de relaciones, orden persistido y consumo compartido por catálogo público |
| Productos | PRO-01 a PRO-06: lista, alta, edición, detalle, imágenes, variantes, ofertas y publicación | CRUD, activo/web, keywords, variantes, ofertas y conflicto verificados en staging; faltan imágenes/R2 | CRUD Turso completo, activo y web independientes, `Gratis`, disponibilidad, preview y responsive |
| Imágenes | PRO-03: subir, estado, alt, reordenar, portada y eliminar | Ausente | Binarios R2, metadatos Turso, checksum, confirmación y recuperación de errores |
| Cotizaciones | QUO-01 a QUO-04 y DOC-01: lista, alta/edición, detalle, revisión, conversión y presupuesto | Staging: snapshot, alta/edición, detalle, recarga, cierre, reapertura, conflicto y conversión verificados; imagen y PDF pendientes | Snapshot persistido, edición, cierre/conversión idempotente, imagen elegible y PDF real |
| Pedidos | ORD-01 a ORD-09: lista, alta/edición, detalle, producción, entrega, pago y recibo | Staging: alta, edición, detalle, recarga, conflicto, corte, Hecho, Entregado y origen de cotización verificados; pago y recibo pendientes | Persistencia, estados válidos, `cut_requested` incompatible con Hecho/Entregado y trazabilidad |
| Pagos | PAY-01 a PAY-03: lista, registro global y detalle | API privada y detalle local integrados/verificados; `PaymentsPage` global aún usa fixtures; recibo pendiente | Pagos multimoneda persistidos, listado global, tasa histórica, saldo exacto, idempotencia y recibo |
| Marketing | MKT-01 a MKT-06: centro, segmentos, campañas, edición, resultados y plantillas | Local: borradores reales con alta/edición, todos/manual, conteo y preview; staging, envío y resultados pendientes | Campañas persistidas, destinatarios confirmados, estados reales y atribución explicada |
| Página web | WEB-01 a WEB-05: resumen, tasa, analítica, publicación y banners | Parcial: resumen mock; acciones y tabs ausentes | Tasa manual con historial, publicación controlada, errores, analítica confirmada y CRUD de banners |
| Informes | REP-01 a REP-06: ventas, productos, clientes, pagos, preview y exportación | Ausente: tarjetas con botones deshabilitados | Consultas verificables, filtros, preview y PDF/XLSX/CSV consistentes |
| Configuración | SET-01 a SET-09: empresa, documentos, recordatorios, pagos, integraciones, acceso, backups, exportes y preferencias | Parcial y desactualizado | Persistencia, seguridad y confirmaciones; sin LAN, pairing, SQLite, sync local ni moneda principal |
| Diagnóstico | SYS-01 y SYS-02: sin conexión, errores y reintentos | Parcial: indicador, sin manejo uniforme | Escrituras bloqueadas sin Internet, errores accionables y reintento idempotente |
| Catálogo público coordinado | PUB-01 a PUB-05: inicio, búsqueda/categoría, producto, carrito y estados | No se toca aún | Lee Turso/R2 mediante API pública controlada y conserva la web actual hasta cutover aprobado |

Reglas de cierre transversal:

- [ ] Cada control visible ejecuta una acción real o se oculta hasta estar listo.
- [ ] Todos los listados comparten columnas alineadas en desktop y pares
  etiqueta/valor compactos en móvil; la columna Acciones conserva el mismo eje.
- [ ] Ningún tab común produce scroll horizontal ni parte palabras en 393 px.
- [ ] Dinero usa enteros y dos decimales; cero se muestra `Gratis` donde aplica.
- [ ] Producción, entrega y pago son estados separados y compatibles.
- [ ] Una recarga conserva los cambios confirmados porque vienen de Turso.
- [ ] El navegador no contiene credenciales ni aplica reglas críticas por sí solo.
- [ ] Las escrituras aceptan reintento seguro, auditoría y revisión optimista.
- [ ] Supabase y la web pública permanecen intactos hasta el cutover aprobado.

## Secuencia inmediata vigente

1. **F3-A, clientes:** CRUD, búsqueda, archivo, recarga y contacto están
   verificados en staging. Los CUS que dependan de módulos comerciales se
   cierran con sus respectivos módulos.
2. **Cierre residual F2:** documentar `/control` autenticado y completar manejo
   uniforme de errores/observabilidad sin PII dentro del corte que lo necesite.
3. **F3-B, catálogo:** F3-B.1 está verificado localmente y F3-B.2 Productos
   cerró su smoke autenticado en staging. PRO-03 queda preparado para R2 sin
   guardar Base64.
4. **F4, archivos:** R2 staging y PRO-03/WEB-05 con lote pequeño y checksums.
5. **F5, operación comercial:** Cotizaciones, Pedidos y su conversión están
   verificados en staging; sigue pagos → documentos.
6. **F6, explotación:** dashboard real, informes, marketing, analítica y web.

No saltar a campañas, informes o migración masiva mientras no exista un CRUD
vertical persistido y verificado. La UI puede diseñarse en paralelo contra
contratos cerrados, pero no marcarse operativa.

## Plantilla de tareas delegadas

- **Equipo:** máximo un implementador y un revisor por corte; reutilizar ambos
  para correcciones y revalidación, sin agentes auxiliares ni trabajo paralelo
  sobre los mismos archivos.
- **OMP:** DeepSeek V4 Pro es orquestador/revisor y `publiex-implementer` usa Ox.
  Puede haber dos implementadores activos únicamente en cortes independientes,
  aislados y sin archivos compartidos; los patches se integran uno por uno.
- **Secuencia:** implementar → verificar → revisar por navegador/código →
  corregir con el mismo implementador → comprobar → documentar.
- **Objetivo:** resultado único y observable.
- **Contexto:** secciones exactas de `SPECS.md`, `STYLE.md` y archivos relevantes.
- **Dependencias:** gates previos y aprobación aplicable.
- **Archivos/servicios permitidos:** alcance explícito.
- **Acceptance criteria:** checklist verificable.
- **Verification:** pruebas automáticas y manuales.
- **Rollback:** cómo regresar sin perder datos.
- **Fuera de alcance:** decisiones no delegables.
- **Entrega:** diff, resultados, riesgos y evidencia.

## Próximo corte propuesto

F5-B2a, F5-B2b y F5-B2c quedan cerrados localmente. F5-B2a dejó el contrato,
migraciones `0015`/`0016` y repositorio transaccional; F5-B2b expuso rutas
privadas y el cliente API; F5-B2c conectó métodos, saldo, listado por pedido y
registro USD/VES en el detalle responsive. Evidencia en
`docs/payments-f5b2a/`, `docs/payments-f5b2b/` y `docs/payments-f5b2c/`.

Preparar **F5-B2d — lista global de Pagos**: cerrar el contrato de consulta,
implementar ruta privada con filtros/paginación, sustituir fixtures de
`PaymentsPage`, cubrir estados y verificar responsive móvil/escritorio. El
corte será local y no incluirá recibo/PDF, R2, migraciones remotas, despliegue ni
cambios de infraestructura. Antes de modificar API o UI debe presentarse el
cambio exacto y recibir aprobación.

F5-A1a a F5-A1f y F5-B1a a F5-B1d están cerrados y operan en staging. F4-A2
continúa separado porque requiere autorización de infraestructura R2 y
reconciliar antes el drift histórico de `0011_product_media.sql`.

- [x] **F3-B.2a — Contrato, migración y repositorio:** tablas `products`,
   `product_variants` y `quantity_discounts`, validadores, repositorio
   transaccional, revisión optimista, auditoría y tests server-side.
- [x] **F3-B.2b — API y cliente de datos:** rutas protegidas de lista, detalle,
   alta y edición; `ETag`/`If-Match`, idempotencia, errores uniformes y cliente
   API tipado con tests.
- [x] **F3-B.2c — Cuadrícula y publicación:** cuadrícula real de tarjetas,
   búsqueda, filtros, estados de carga/error/vacío, switch independiente
   `is_web_visible`, disponibilidad pública, switch independiente `is_active` y
   responsive desktop/móvil. La lectura autenticada, presentación y escritura
   en staging están verificadas.
- [x] **F3-B.2d — Editor de producto local:** alta/edición/detalle, variantes,
   medidas, precio exacto, `Gratis`, ofertas fijas por unidad, validación y
   responsive, más keywords relacionales en contrato/Worker/migración/editor.
   El smoke autenticado de persistencia, variante, oferta y conflicto quedó
   cerrado el 2026-08-22.

- [x] **F3-A — Smoke autenticado de Clientes:** alta, recarga, detalle, edición,
   búsqueda, WhatsApp y archivo verificados en staging con datos ficticios.
- [x] **F4-A1 — Contrato, migración y repositorio de metadatos:** migración
   aditiva `0011_product_media`, contratos validados y repositorio transaccional
   para `media_objects` y `product_media`; cubre orden, portada activa, ALT,
   MIME, dimensiones, bytes, checksum SHA-256, clave R2 única, borrado lógico,
   conflictos de dominio y rollback. Evidencia:
   `docs/verification/2026-08-22-f4a1-product-media-metadata.md`.
- [ ] **F4-A2 — Adaptador y carga R2:** queda fuera de F4-A1. Requiere una
   aprobación separada para binding, bucket staging, carga mediada por Worker,
   compensación y smoke con un lote pequeño.
- [x] **MKT-A1a — Contrato, migración y repositorio:** campañas `draft` por
   correo, selección `all`/`manual`, destinatarios concretos con snapshots,
   revisión optimista, auditoría sin PII, resolución atómica y rollback. No
   incluye proveedor ni envío. Evidencia:
   `docs/verification/2026-08-22-mkt-a1a-campaign-drafts.md`.
- [x] **MKT-A1b — API y cliente tipado:** rutas privadas de lista, detalle,
   alta y edición; errores uniformes, idempotencia de alta, `ETag`/`If-Match` y
   cliente TypeScript probado. No incluye interfaz ni envío. Evidencia:
   `docs/verification/2026-08-22-mkt-a1b-campaign-api-client.md`.
- [x] **MKT-A1c — UI de borradores:** datos y métricas mock reemplazados por
   lista real, estados carga/error/vacío y editor alta/edición con selección
   `all`/`manual`, conteo y preview. La revisión única corrigió recuperación de
   conflictos, snapshots removibles y carreras de búsquedas/detalle. La UI fue
   aprobada en 1440x900 y 393x852; evidencia:
   `docs/verification/2026-08-22-mkt-a1c-campaign-ui.md`.

MKT-A1c no enviará correos ni calculará atribución comercial. Proveedor, outbox,
envío, métricas, producción y despliegue quedan fuera hasta autorización
específica.

Los archivos temporales creados exclusivamente para un subcorte se eliminan al
cerrarlo, previa comprobación de su ruta. Se conservan código, migraciones,
tests, contratos, evidencia de `docs/verification/`, decisiones y este roadmap.

Esta ruta documental no autoriza crear recursos, modificar código, migrar datos,
hacer commit/push o desplegar.
