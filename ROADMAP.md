# ROADMAP — Publiex Administrativo V1 online

> Última revisión: 2026-09-24, después de desplegar en staging el SHA
> `6ce1b87c7488983f404fdaf90858dca85579fdcc` (PR #48: cierre documental del
> gate Auth0 y enrutado `/healthz` en Static Assets; incluye PR #84–#88) con
> smoke de solo lectura y sin migraciones remotas;
> y de arrastrar el historial previo ya verificado localmente o en staging
> según sus notas (UI-LISTS, WEB-A*, F4/F5/F6/F8, COT/NUM/RET, MKT, Shell,
> SET, etc.).
> Decisión vigente: web pública y administrativo son aplicaciones, Workers,
> orígenes y pipelines separados; cada frontend comparte origen solo con su
> propio Worker/API. Turso Cloud es la base única y Cloudflare R2 almacena
> archivos. El scaffold local-first queda congelado. La web y
> Supabase no se retiran hasta tener el reemplazo completo, validado y aprobado.
> Esta revisión incorpora F8-A2: degradación local accionable ante fallos
> inyectados de Turso/R2, reintento explícito en lecturas y conservación del
> borrador ante mutaciones rechazadas. También incorpora F8-A3: foco inicial,
> trapping de teclado, Escape, restauración del foco y asociaciones de hints y
> errores en los primitives compartidos, con regresiones de alta rápida,
> pagos, marketing y cotización cubiertas localmente. F8-A4 audita los controles
> visibles del administrativo y evita que `Escape` cierre modales mientras una
> mutación está en curso; las preferencias sin proveedor activo quedan
> explicadas como tales. F8-A5 añade una matriz local de integridad transversal
> para origen, validación estricta, idempotencia, revisión optimista, auditoría
> y rollback ante fallo de persistencia. F8-A6 añade la matriz de lecturas
> privadas: autenticación uniforme, rechazo temprano de queries no admitidas y
> allowlists exactas de respuestas sin credenciales ni detalles internos. F8-A7
> añade una política explícita de caché para respuestas privadas: JSON sin
> almacenamiento en navegador o CDN, binarios históricos solo con caché privada
> y `CDN-Cache-Control: no-store`, sin alterar las rutas públicas del catálogo.

## Reglas de ejecución

- [ ] Leer `AGENTS.md`, `README.md`, las secciones relevantes de `SPECS.md` y
  `docs/STYLE.md` antes de actuar.
- [ ] Trabajar por cortes verticales pequeños: contrato → esquema → API → UI →
  tests → verificación.
- [ ] Presentar cambio, impacto, alternativas, riesgos, verificación y rollback
  antes de cualquier implementación o modificación externa.
- [ ] Cerrar cada corte aprobado con verificación, commit, push y pull request
  según `docs/decisions/0013-git-delivery-workflow.md`; no extender esa
  autorización a datos, infraestructura, despliegues o decisiones adyacentes.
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

- [x] Dashboard sin atajos y secuencias apiladas (2026-09-27, staging): el
  resumen ya no muestra «Nuevo pedido» ni «Nueva cotización». Cada secuencia
  apila prefijo, próximo número y relleno. Versión
  `1630197d-75e9-493e-b34e-4798a3c02d6f`, commit `dd6268b`. Evidencia:
  [`docs/verification/2026-09-27-dashboard-sequences-visual.md`](docs/verification/2026-09-27-dashboard-sequences-visual.md).

- [x] Dashboard en el menú y resumen visual (2026-09-25, local): el sidebar
  lista «Dashboard» antes de Operación. El resumen usa cuatro tarjetas, con
  Ventas del mes en azul invertido, gráfico con eje vertical de monto y eje
  horizontal de día, alertas al lado y pedidos con actividad debajo. En móvil
  sigue «Inicio». Evidencia:
  [`docs/verification/2026-09-25-dashboard-nav.md`](docs/verification/2026-09-25-dashboard-nav.md).

- [x] Touch targets móvil administrativo (2026-09-24): padding/scroll bajo nav,
  moneda 44px, `sm` 44px, pagos/resumen de pedido y pestañas Google Contacts
  en wrap; evidencia en
  [`docs/verification/2026-09-24-admin-mobile-touch-targets.md`](docs/verification/2026-09-24-admin-mobile-touch-targets.md).
  Solo CSS local; sin deploy.

- [x] Carga y SEO del catálogo público (2026-09-24, PR #92, en `main` y en
  staging): `/catalog` usa entry propio, fuentes latinas 400/600/800, imágenes
  con prioridad o carga diferida y cabecera con título, canónico, Open Graph y
  JSON-LD. El SHA desplegado es `317ad048c3ddf9ce5061b71938e7335fa41d0a64`,
  versión de staging `3c9dad88-0799-4d53-983b-56cd30c2fc6c`. Sin prerender,
  sitemap ni caché de la API. Producción sin cambios. Evidencia:
  [`docs/verification/2026-09-24-catalog-load-seo.md`](docs/verification/2026-09-24-catalog-load-seo.md).

Separar siempre **local** de **staging**: la rama de integración contiene los
  cortes WEB-A1, WEB-A2a, F5-B2e, F5-B2i, F6-A, F6-A1, F6-A2, F6-B, F6-C, SET-A1, SET-A2, SET-A3 y SET-A4 verificados, pero su presencia no
  demuestra que el Worker remoto ejecute esas versiones. Staging v2 ya tiene las
  migraciones `0001`–`0043` y solo contiene fixtures ficticios/sintéticos de smoke;
  `0027` se aplicó en el gate remoto F5-B2f-online y `0028` en el smoke Gmail
  controlado. El fixture de cotización se
  retiró por identificador exacto. No contiene datos reales. El Worker de staging,
  la reconciliación de media y el smoke de mutaciones se mantienen como gates
  separados. El corte posterior F5-B2f-PDF-on-demand cambia el flujo vigente:
  los PDFs nuevos se generan en memoria y el POST de nuevas cargas de
  `document_files` queda bloqueado con `410 DOCUMENT_PERSISTENCE_DISABLED`;
  GET/contenido/DELETE
  y la reconciliación solo atienden artefactos históricos hasta un inventario y
  purga aprobados. Producción sigue sin cambios.

  La rama integrada añade la migración `0028_email_gmail_dispatch.sql` para el
  despacho Gmail controlado; staging v2 la tiene aplicada, conserva secrets
  OAuth separados y pasó un smoke autenticado de un solo mensaje. El flag
  `EMAIL_DELIVERY_ENABLED` quedó desactivado después de la prueba.

- [x] Flujo de implementación actualizado a Codex-only el 2026-08-28: Luna
  `max` es el único modelo que implementa, prueba, revisa y corrige cada corte;
  Sol `medium` queda limitado a planificación y documentación solicitadas de
  forma expresa. OMP/Ox/DeepSeek quedan como configuración histórica, no como
  flujo vigente. El cierre Git se rige por la autorización permanente de la
  decisión 0013; despliegue, infraestructura y secretos conservan aprobación
  separada. Decisión: `docs/decisions/0009-codex-luna-max-workflow.md`.

- [x] Flujo Git corregido el 2026-09-01: `main` pasa a ser la fuente integrada,
  cada corte usa una rama corta y su cierre incluye commit, push, PR, integración
  verificada y eliminación de la rama. La rama histórica de Productos se
  conserva por etiqueta antes de retirarla y no se mezcla su migración antigua.
  El trabajo técnico permanece con el implementador/revisor asignado, pero el
  cierre Git determinista se delega al responsable de entrega para ahorrar
  razonamiento; cualquier conflicto o fallo vuelve al implementador/revisor.
  Push/merge no implican deploy. Decisión:
  `docs/decisions/0013-git-delivery-workflow.md`.

- [x] Arquitectura de despliegue separada aprobada el 2026-08-30: la web
  pública permanece en `Alegark/CatalogoPubliex` y el administrativo en este
  repositorio; cada uno tendrá Worker, dominio, política de acceso y pipeline
  propios. `/catalog` es transitorio y debe extraerse antes del cutover.
  Decisión: `docs/decisions/0011-separated-public-admin-deployments.md`.
  Verificación documental: `docs/verification/2026-08-30-deployment-separation-docs.md`.

- **Estado de cortes recientes:** RET-A2 quedó cerrado e integrado (visibilidad
  reciente y retención total de cotizaciones cerradas; RET-A1 permanece como
  contrato histórico). NUM-A1 permanece integrado y verificado en staging con
  la salvedad documentada de viewport móvil. **TODO/DECISION: siguiente corte.**

- **GC-A1 + GC-A2 mínimo + GC-A3 (integrado en `main`, PR #82):** contrato
  allowlisted, permiso `customers.contacts.manage`, migración aditiva
  `0044_google_contacts`, OAuth state/callback server-side, cifrado AES-GCM,
  proveedor People API con fetch inyectable, conexión owner-only, réplica,
  propuestas y confirmación transaccional están en `main` (rama histórica
  `codex/gc-contacts-sync` ya integrada). Clientes incorpora una bandeja mínima
  con preview, categorías, edición, resolución de conflictos, selección
  explícita de WhatsApp y confirmación idempotente. GC-A3 agrega el coordinador
  al cron existente, guarda durable de elegibilidad/lease y logs allowlisted.
  Staging sigue **sin** `0044` aplicada ni OAuth de contactos activado; el código
  GC puede estar en el Worker con el sync apagado. Evidencia local:
  `docs/verification/2026-09-15-gc-a1-a2-local-checkpoint.md`.

- **Staging 2026-09-24 (catálogo, PR #92):** el Worker `publiex-admin` de
  staging corre el SHA `317ad048c3ddf9ce5061b71938e7335fa41d0a64` como versión
  `3c9dad88-0799-4d53-983b-56cd30c2fc6c` (rollback
  `7d63ddc4-578d-4229-a4c5-d75adb771daa`, SHA `6ce1b87c`). Incluye el entry
  separado de `/catalog` y la cabecera SEO de ese módulo. Sin migraciones
  remotas. Smoke: `GET /catalog` → 200 con `index-AIrb5s1t.js`;
  `GET /api/v1/health` → 200. Evidencia:
  `docs/verification/2026-09-24-catalog-load-seo.md`.

- **Staging anterior 2026-09-24 (hardening + Auth0 gate, PR #84–#88 y #48):**
  versión `7d63ddc4-578d-4229-a4c5-d75adb771daa`, SHA
  `6ce1b87c7488983f404fdaf90858dca85579fdcc` (rollback de entonces
  `228c65cf-bb52-4891-8a73-3ad97d2bb693`, SHA `83d7c8e`). Incluye
  payment-ves-amount-order-tax (#84), worker-security-hardening (#85),
  commercial-flow-corrections (#86), customers-contacts-marketing (#87),
  products-reports-bundle (#88) y auth0-staging-gate-closeout (#48). Sin
  migraciones remotas (`0001`–`0043` intactas; `0044` no aplicada). Evidencia:
  `docs/verification/2026-09-24-staging-deploy-hardening-cuts.md`.

- **Corte worker-security-hardening (2026-09-24, desplegado en staging):** Access
  JWT fail-closed por `kid`, PKCE S256 en Google Contacts (verifier en cookie
  HttpOnly), recalculo/tope de `amount_usd_minor` en analytics público, upload
  multipart con tope de stream/413/411, e `idempotency_key` obligatorio en
  pagos. Rate limit distribuido del intake analytics y mutaciones admin quedan
  como TODO/DECISION. Evidencia:
  `docs/verification/2026-09-24-worker-security-hardening.md`.

- **Corte commercial-flow-corrections (2026-09-24, desplegado en staging):**
  advertencia al entregar con saldo, precarga de tasa desde
  `GET /api/v1/web/rate`, preview de totales con `quantity_discounts` vía
  `@publiex/domain`, encadenado de `supersedes_receipt_id` y pie fijo del modal
  de pago. Evidencia:
  `docs/verification/2026-09-24-commercial-flow-corrections.md`.

- **Corte customers-contacts-marketing (2026-09-24, desplegado en staging):**
  dedup Google Contacts evalúa email con teléfono no coincidente y conflictos
  cruzados; outbox separa `error_count`/`retry_count`, alinea elegibles con
  `next_attempt_at` y deja `terminal_outcome` nulo en reintentos; header de
  Clientes sin contadores locales engañosos; Auth0 fail-closed en rutas GC;
  helpers JSON compartidos. Evidencia:
  `docs/verification/2026-09-24-customers-contacts-marketing.md`.

- **Corte products-reports-bundle (2026-09-24, desplegado en staging):**
  `variant_count` solo activas; soft-delete de media elimina `product_media` en
  la misma transacción; fecha de negocio `America/Caracas`; exportadores
  PDF/XLSX e `/catalog` por import dinámico/lazy; filtro de categoría en
  informe de productos queda como TODO/DECISION (sin `category_id_snapshot`).
  Evidencia: `docs/verification/2026-09-24-products-reports-bundle.md`.

- **Corte order-tax-controls (2026-09-24, local):** checkbox IVA y tasa en el
  resumen de `NewOrderPage`, precarga desde configuración de documentos en altas,
  validación 0–100 % y envío de `tax_enabled`/`tax_rate_basis_points` al
  guardar. Evidencia:
  `docs/verification/2026-09-24-order-tax-controls.md`.

- [x] Worker de staging desplegado con Static Assets y protegido por Access OTP.
- [x] Staging actualizado al commit exacto `5ec1d46` el 2026-08-25; versión
  Worker `ed5a5d92-dd86-497b-ae0a-4eb2d852ef7e`. La migración `0014_orders` y
  el smoke autenticado confirmaron alta, edición, recarga, estados, corte,
  conflicto optimista y conversión Cotización → Pedido. Evidencia en
  `docs/verification/2026-08-25-f5b1d-orders-staging.md`.
- [x] Shell y módulos visuales recorridos en escritorio y viewport 393x852.
- [x] Smoke local responsive del panel y `/catalog` repetido el 2026-08-30:
  DOM completo, consola sin errores/avisos y sin overflow horizontal en
  1280x720 y 393x852; el panel sin sesión conserva sus 401 esperados y el
  catálogo público sus lecturas 200. Evidencia:
  `docs/verification/2026-08-30-local-responsive-smoke.md`.
- [x] Última verificación local del 2026-08-31, después de los cortes MKT-A3,
  MKT-A4a/MKT-A4b/MKT-A4c y Shell-A3 de persistencia de segmentos, contrato,
  outbox, consentimiento y preparación local de correo, conectividad del shell,
  MKT-A2 de audiencia de Marketing, F3-A de correo, F2 residual y Shell-A1/A2
  búsqueda global, F4-A1b de metadatos de imágenes, F4-A2a de preparación local
  de carga mediada, F4-A2b de lectura privada y vista previa, F4-A2c de media
  privada de banners, WEB-A2a de
  metadatos de banners, F5-B2f-PDF de exportación de recibos, F5-B2g-PDF de
  exportación de presupuestos y F5-B2f-online de gestión local de artefactos
  PDF, incluido el panel de documentos
  local y Shell-A4 de bloqueo de mutaciones sin conexión, PUB-A1 de lectura
  pública controlada del catálogo, PUB-A2/PUB-A3 de UI pública local y F8-A1 de
  hardening de origen/cabeceras, CUS-A2 y CUS-A3, F4-A2c, F4-A2d y F4-A2e:
  681 pruebas del workspace y 2 del manifest de inventario (683 comprobaciones), lint, formato,
  typecheck, builds, Wrangler dry-run, escaneo del bundle y verificación de
  estructura aprobados; el pipeline completo fue revalidado el mismo día y
  conserva esos 683 resultados. El coordinador de
  archivado quedó aislado en `customer-archive.ts` y lint ya no reporta warnings.
- [x] Revalidación del workspace el 2026-09-02 después de F5-B2i: estructura,
  lint, formato, typecheck, 734 pruebas, manifest, builds, Wrangler dry-run y
  escaneo del bundle aprobados. El dry-run solo mostró el `EROFS` preexistente
  del log local y no hizo escrituras remotas.
- [x] Revalidación del workspace el 2026-09-02 después de F5-G1 y F5-G2:
  estructura, lint, formato, typecheck, 748 pruebas, manifest, builds,
  Wrangler dry-run y escaneo del bundle aprobados. El dry-run solo mostró el
  `EROFS` preexistente del log local; no hizo escrituras remotas. Las pruebas
  nuevas de F5-G2 y F8-A2 usan únicamente fixtures, SQLite efímera y fallos
  inyectados; no tocan servicios externos.
- [x] Corte local de UI y exportación de informes verificado el 2026-09-09:
  los switches `Activo`/`Web` se distribuyen en fila y se apilan solo en el
  breakpoint estrecho; las tres secuencias tienen campos y etiquetas alineados;
  `Exportar PDF` genera un PDF A4 paginado desde un Blob temporal, sin impresión
  del navegador, llamadas de red ni persistencia. El pipeline completo pasó con
  810 tests y la revisión visual se hizo en 1280 px y 687 px. Staging y
  producción no se modificaron. Evidencia:
  `docs/verification/2026-09-09-ui-polish-local.md`.
- [x] Corte local de feedback integral del administrativo verificado el
  2026-09-09: sugerencias para clientes/productos y palabras clave, selector de
  variantes, imágenes pendientes al crear productos, alineación responsive de
  filtros/tabs, tasa y publicación informativas, destinos de banners,
  analíticas de vistas/agregados/WhatsApp, filtros de métodos de pago, altas de
  métodos con códigos internos seguros y PDF paginado. `pnpm check` pasó con
  816 tests; la revisión visual local se realizó en 687×552 px. La migración
  `0034_analytics_product_views.sql` permanece solo local; no se modificaron
  staging, producción ni servicios remotos. Evidencia:
  `docs/verification/2026-09-09-admin-feedback-local.md`.
- [x] Corte local de pedidos y cotizaciones verificado el 2026-09-10: el
  selector de productos permanece cerrado hasta la búsqueda y elimina IDs
  internos, las líneas se recomponen sin overflow, las listas muestran el
  cliente con fallback explícito, cotizaciones abiertas permiten convertir o
  cerrar, y los pedidos permiten revertir estado o eliminarse con precondición,
  idempotencia, auditoría y bloqueo de historial financiero. `pnpm check` pasó
  con 821 pruebas y 8 comprobaciones de inventario. No se desplegaron cambios
  ni se modificaron staging, producción, secretos o datos remotos. Evidencia:
  `docs/verification/2026-09-10-orders-quotes-local.md`.
- [x] COT-A1 — implementación local verificada el 2026-09-11: cotizaciones y
  pedidos aceptan cliente existente sin contacto, creación de cliente en
  contexto, contacto temporal y ausencia total de cliente/contacto. La
  migración `0035_nullable_commercial_identity.sql` reconstruye quotes, orders
  y receipts conservando snapshots, líneas, eventos, índices y claves;
  conversión, recibos, pagos, dashboard, listados, vistas previas y PDF
  conservan `null` y muestran `Sin cliente asignado`. `pnpm check` y los tests
  focales pasan. El gate local `vercel:agent-browser-verify` se completó con
  Chrome propio en 1280×720 y 393×852: cuatro opciones, alta/cancelación del
  modal, validación de email, recarga, cierre y conversión con fixtures
  sintéticos locales; overlay ausente, errores de página vacíos y sin overflow
  horizontal. No se accedió a staging/producción ni se usó un mock remoto.
  Evidencia:
  `docs/verification/2026-09-11-cot-a1-identificacion-comercial.md`.
- [x] **COT-A2 — captura de cotización desde el carrito público cerrada en
  staging el 2026-09-13:** la implementación local y la revisión móvil en
  `393×852` quedaron integradas en `admin=cad78e6` y `public=89838d6`. Turso
  `publiex-admin-staging-v2` quedó verificado sin drift, con `0034` ya aplicada
  y `0035`–`0037` aplicadas durante este gate. `publiex-admin` se desplegó como
  `c23f84b2-ffca-47d4-a1ac-04765ebcecff` y respondió 200 en health; luego
  `publiex-web-staging` se desplegó con Service Binding
  `ADMIN_QUOTE_INTAKE` y Rate Limit `PUBLIC_QUOTE_ATTEMPT_LIMIT` (5/60 s) como
  `07d2a6d8-0de4-459b-b98b-2075f61c8778` con captura apagada y se promovió a
  `9553874d-9ab0-4d7c-ba2e-e7b66b0b3563` con
  `PUBLIC_QUOTE_CAPTURE_ENABLED=true`. El fallback apagado devolvió 503;
  staging confirmó 201, replay 200, precio cambiado 409 y 429 con
  `Retry-After: 60`. Turso confirmó cotizaciones `source=web` sin cliente ni
  contacto y cuota diaria transaccional. El rollback probado es redeployar el
  mismo Worker con el flag apagado, conservando cotizaciones y carrito. No se
  tocó Vercel, producción ni DNS. Evidencia:
  `docs/verification/2026-09-13-cot-a2-staging.md`, además de las evidencias
  locales `docs/verification/2026-09-11-cot-a2-admin.md` y
  `docs/verification/2026-09-11-cot-a2-public.md`. El 2026-09-14 UTC se corrigió
  el incidente reproducido en la web pública: el flag estaba activo en el
  Worker pero no se propagaba al bundle Vite. El PR público #14 se integró sin
  squash como `1cec600`; la versión `75bc8dc2-a243-4ede-bc79-8824e5e1ac1f`
  creó manualmente la cotización `#00022` desde la UI real, abrió WhatsApp con
  su referencia y dejó la fila visible en Admin como `Origen: Web`. La revisión
  móvil anterior permanece vigente porque no cambió la UI. Vercel, producción y
  DNS siguen intactos.
  El 2026-09-14 UTC se corrigió además el falso rechazo de productos por encargo
  y se restauró el CTA público final. El admin se integró como
  `a7676128448801010034545577aa1b591dd05f23` (PR #66) y el público como
  `b8980a8d1e29fc22fd0061a6d3105b01220f2002` (PR #15), ambos sin squash.
  `publiex-admin` quedó desplegado en staging como
  `49089cad-461c-4fcd-8c33-04dd1259b1f5` y `publiex-web-staging` como
  `fedbdbfb-ef8d-4888-be1f-968c35d480a4`, con `ADMIN_QUOTE_INTAKE` y
  `PUBLIC_QUOTE_ATTEMPT_LIMIT` (5/60 s); no hubo migraciones nuevas.
  La causa fue `Biombo Giratorio` (`6e35b011-ffb3-55c8-108a-f070093c23ff`),
  cuya variante sintética `Estándar` (`variantId=null`) tenía
  `web_available_quantity=0`, valor que significa `Por encargo`. El validador
  admin ya no confunde ese estado con inexistencia y no reserva inventario.
  La UI real creó `#00023` y `#00024` con el mismo carrito en dos clics
  deliberados; ambas filas quedaron como `Origen: Web`, `Sin cliente asignado`,
  una línea y `$80.00`. El smoke HTTP adicional creó `#00026` con `201`, repitió
  `200/replayed=true` sin nueva secuencia y verificó la allowlist exacta sin
  `request_id`. WhatsApp recibió `Pedido #00023` y `Pedido #00024`; el CTA es
  exactamente `Enviar pedido al WhatsApp` y la experiencia pública no muestra
  lenguaje interno de cotización. La revisión móvil real en `393×852` mostró
  el drawer completo, `scrollWidth=393` y `overflow=false`. El subtotal de la
  captura original no se modificó. Vercel, producción y DNS siguen intactos.
- [x] **COT-A3 — guard comercial por navegador y huella de carrito (corte local
  2026-09-14):** el administrativo incorpora la migración
  `0038_public_quote_duplicate_guards.sql` y el RPC opcional de contexto. La
  cookie first-party es aleatoria, `Secure`/`HttpOnly`/`SameSite=Lax`/`Path=/`;
  Turso solo recibe hashes pseudónimos. La huella server-side usa producto,
  variante, cantidad, factura y total USD validado, excluye la moneda visible,
  y reclama/finaliza dentro de la misma transacción que secuencia y cuota. La
  ventana es de diez minutos con limpieza limitada; el duplicado devuelve la
  referencia anterior, no consume secuencia/cuota y deja que el navegador abra
  WhatsApp. Claves técnicas siguen siendo idempotentes, el rate limit 5/60 s y
  la cuota 100/día permanecen. Tests focales admin (13) y Worker público (9),
  typechecks de ambos Workers y storefront pasan; staging está pendiente de
  aplicar `0038`, desplegar admin primero y público después, activar el flag y
  ejecutar el smoke remoto autorizado. Rollback: flag apagado y redeploy
  compatible, conservando guardas y cotizaciones.
- [x] **COT-A4 — cuota antiabuso por dispositivo y Turnstile progresivo (corte
  local 2026-09-14):** el administrativo añade
  `0039_public_quote_device_daily_usage.sql`, con contador UTC transaccional de
  diez cotizaciones nuevas por hash pseudónimo de cookie y limpieza acotada.
  Las primeras tres pasan sin desafío; de la cuarta a la décima el Worker
  público exige un token Turnstile validado server-side. La undécima y los
  fallos de protección no escriben cotización y abren WhatsApp con un resumen
  genérico. Replay técnico y duplicado COT-A3 se resuelven antes de consumir
  contador, secuencia o cuota global; el rate limit 5/60 s y la cuota global
  100/día permanecen. El contexto RPC separa `visitorHash` y `deviceHash`, y
  los flags de guarda, cuota y Turnstile son independientes. Tests focales
  administrativos (19) y Worker público (26), helper storefront (21) y
  typechecks pasan. El gate remoto aplicó `0038`–`0039`, desplegó admin primero
  y público después, configuró Turnstile en staging y comprobó health, creación,
  replay, deduplicación, cambio de precio, rechazo de token y presencia de la
  marca/filtro `Web · Pendiente de revisión` en Admin. La referencia detallada
  está en `docs/verification/2026-09-14-cot-a4-staging.md`. Queda completar el
  reto Turnstile con interacción humana en móvil y observar un `429` estable
  del binding distribuido antes de cerrar el gate. Rollback: apagar los tres
  flags y redeployar versiones compatibles, conservando tablas, guardas y
  cotizaciones.
- [ ] **NUM-A1 — numeración configurable y renumeración segura de cotizaciones
  (código integrado y staging verificado 2026-09-14):** la configuración
  muestra el próximo número a emitir y bloquea prefijo/relleno después del
  primer documento; `next_value` solo avanza y evita números usados. La
  migración `0040_quote_number_history.sql` hace backfill y reserva números
  históricos incluso después de eliminar una cotización. El endpoint privado
  `POST /api/v1/quotes/:id/renumber` exige entero, razón, `If-Match`,
  idempotencia y permisos existentes; actualiza la secuencia, replay público
  COT-A3, evento y auditoría de forma transaccional, con advertencia reforzada
  para convertidas y sin tocar números de pedidos. El PR #71 se integró sin
  squash en `0e1007b`; `0040` quedó aplicada sin drift y el Worker staging
  está en `318214a8`. El smoke autenticado renumeró `00039` a `00150`, conservó
  el historial y actualizó la referencia del guard COT-A3; `quote.next_value`
  quedó en 151. Evidencia: `docs/verification/2026-09-14-num-a1-quote-numbering-local.md`
  y `docs/verification/2026-09-14-num-a1-quote-numbering-staging.md`. Falta
  únicamente repetir la captura visual 393×852 con un navegador que aplique el
  viewport solicitado; la extensión Edge disponible mantuvo 1272×507.
- [x] **RET-A1 — retención y purga segura de cotizaciones cerradas (contrato
   histórico integrado y validado en staging 2026-09-14):** `0041` y `0042`
   permanecen intactas. La política owner-only, la marca persistida, el lote
   transaccional de 50, historial de números, ledger mínimo, agregado mensual,
   tombstones R2, exclusiones de estado/órdenes, reapertura, cron y flag
   independiente quedaron verificadas. RET-A2 sustituye la semántica inicial
   de calendario y conserva sus protecciones y evidencias. El PR #74 se integró
   sin squash en `9d46eb3c0835eb42ead10ef164d47a29fec90496`; `0042` quedó
   aplicada sin drift y el Worker staging se validó apagado y encendido con
   `205cc3de-7f5d-4eff-bb9e-aa2fb798de7a` y
   `4907b52c-30f9-491b-b75b-aff9943e8726`. Evidencia:
   `docs/verification/2026-09-14-ret-a1-closed-quote-retention-local.md`,
   `docs/verification/2026-09-14-ret-a1-closed-quote-retention-staging.md` y
   `docs/decisions/0023-closed-quote-retention.md`.
- [x] **RET-A2 — visibilidad y retención total de cotizaciones (validado en staging
   2026-09-15):** QuotesPage filtra en Worker por `quotes.created_at` a los
   últimos 30 días y ofrece `Mostrar anteriores` para consultar todo el histórico
   combinando búsqueda, estado, origen web y paginación existente. La
   configuración owner-only conserva `1`, `3`, `6`, `12`, `24` meses o `Nunca`;
   el valor final de borrado es `closed_at + retention_months`, mientras
   `grace_days` solo fija el aviso dentro de ese plazo con tope en `closed_at`.
   `retention_purge_at` queda inmóvil después de marcar; `Nunca` suspende marcas y
   purgas y conserva las fechas comunicadas para una reactivación explícita. La
   migración aditiva `0043_quote_retention_total_period.sql` quedó aplicada sin
   drift, actualiza únicamente el marcador inicial de `0041` y crea el índice de
   creación; `0041`/`0042` permanecen intactas. El Worker exacto de staging se
   validó primero con el flag apagado y después encendido; settings finales:
   3 meses totales y 30 días de aviso. El fixture sintético 00151 se marcó y
   purgó por el cron real con ledger, historial, agregado y auditoría, sin
   `DELETE` manual. Producción, Vercel, DNS, Supabase y el repositorio público
   permanecen fuera de alcance. Evidencia:
   `docs/verification/2026-09-15-ret-a2-quote-visibility-retention-local.md`,
   `docs/verification/2026-09-15-ret-a2-quote-visibility-retention-staging.md`
   y `docs/decisions/0023-closed-quote-retention.md`.
- [x] **UI-LISTS — Corte local de listados operativos (2026-09-10):** Pedidos,
  Cotizaciones y Clientes comparten una distribución reutilizable: filas
  compactas desde 960 px útiles, fila rica de dos niveles entre 600 y 959 px y
  tarjetas desde 600 px hacia abajo. La lista elimina el selector de estado,
  conserva Ver y la siguiente acción visibles, mueve acciones secundarias a un
  Menu accesible y agrupa la actividad de Clientes. La revisión visual real
  cubrió 1440, 1024, 393 y 320 px; `pnpm check` pasó con 823 tests y 8
  comprobaciones de inventario. El preview usa fixtures sintéticos bajo
  `.review-shots` ignorado; no se desplegaron cambios ni se modificaron
  staging, producción, secretos o servicios remotos. Evidencia:
  `docs/verification/2026-09-10-operational-lists-local.md`.
- [x] Staging actualizado el 2026-09-09 al `main` integrado (`1eb6b5b`) en el
  Worker `publiex-admin`, versión
  `edd7e682-25e4-47ea-9fd7-eb1099e3a4bf`, con `--keep-vars`. El smoke autenticado
  confirmó Productos, Cotizaciones, Configuración, Informes y Página web; la
  web pública staging continuó operativa. `0034_analytics_product_views.sql`
  no se aplicó y queda pendiente de autorización remota antes de validar
  analíticas `product_view`. Evidencia:
  `docs/verification/2026-09-09-admin-feedback-staging.md`.
- [x] Gate de sesión Auth0 verificado el 2026-09-09: staging publicó el commit
  `56f4c76` en la versión Worker
  `3f9bb6fa-6faf-461a-ab18-3abb551928b4`; el administrativo ya no monta el
  shell mientras `/api/v1/session` está en `checking` y conserva el redirect a
  Auth0 para `unauthorized`. El test focal y el smoke remoto llegaron a
  Universal Login y mantuvieron activa la sesión autenticada. Evidencia:
  `docs/verification/2026-09-09-auth-session-gate-staging.md`.
- [x] Preparación local F4-A2 verificada el 2026-09-03: `create-batch-plan.mjs`
  exige mapping explícito, SHA-256, tamaños, claves seguras y scope de staging;
  limita a 25 operaciones, ordena determinísticamente y solo emite
  `mode: "plan-only"` sin red. No marca la copia ni la migración remota como
  operativas. El snapshot inspeccionado contiene 78 registros (77 de productos
  y 1 de banners), pero no incluye binarios físicos ni `media-mapping.json`, por
  lo que aún no existe un lote ejecutable. Una comprobación de fuente pública
  encontró 67 URLs de productos y el banner disponibles, pero 10 URLs de
  productos devuelven `NoSuchKey` y requieren backup o export alternativo.
  Evidencia en
  `docs/verification/2026-09-03-r2-batch-plan-local.md`.
- [x] **MIG-STG-CAT-A1 — importación del catálogo a staging:** la preparación
  local quedó reproducible con 7 categorías, 37 productos, 99 variantes, 284
  keywords operativas (285 de origen y una colisión normalizada documentada),
  8 descuentos, 133 enlaces de producto-media, 1 banner y 134 binarios con
  24.819.038 bytes verificados. El 2026-09-08 el preflight remoto confirmó
  cero conflictos, se aplicaron `0030`/`0031`, R2 verificó 134/134 objetos en 6
  lotes y el importador transaccional cargó el catálogo en
  `publiex-admin-staging-v2` con productos visibles solo en staging. El
  convertidor conserva `0,27 cm` como `2,7 mm = 2700 µm`, con micrómetros como
  representación canónica en Turso y hasta tres decimales en la UI. El smoke
  SQL confirmó conteos, stock, tasa, banner con media y cero violaciones de FK;
  el Worker público aún requiere el adaptador µm→mm y un smoke visual con
  datos reales. Supabase, Vercel y producción permanecen intactos. Evidencia:
  `docs/verification/2026-09-08-catalog-import-staging.md`, preparación local
  en `docs/verification/2026-09-08-catalog-import-preparation.md` y decisión
  `docs/decisions/0015-catalog-thickness-migration.md`.
- [x] Recuperación acotada de media verificada el 2026-09-03: se descargaron
  localmente 67 imágenes de productos y un banner desde Supabase, con tamaños
  coincidentes; diez referencias confirmaron `NoSuchKey` tanto por HTTP como
  por consulta de solo lectura a `storage.objects`. Se restauraron únicamente
  cuatro medias sintéticas cuyos bytes originales estaban disponibles, bajo
  sus claves R2 exactas, con SHA-256 coincidente, estado Turso `ready`, portada
  y auditoría `restore`. El 2026-09-04, una sesión autenticada de Edge
  confirmó las dos portadas privadas en `/products` (920×704), sin errores de
  la aplicación. No se modificó producción ni Supabase. La evidencia está en
  `docs/verification/2026-09-03-supabase-media-recovery.md`; el lote masivo y
  el mapping de productos reales siguen pendientes.
- [x] Auditoría local de fuentes faltantes verificada el 2026-09-04: se
  buscaron los diez UUID `NoSuchKey` en los directorios locales de trabajo y en
  el checkout/historial de `Alegark/CatalogoPubliex`, sin encontrar copias ni
  asociaciones verificables. Las imágenes genéricas existentes no se asignan
  como reemplazos. La migración requiere un export/backup autorizado, checksum
  SHA-256 y mapping explícito por producto; no se hicieron escrituras externas.
  Evidencia en
  `docs/verification/2026-09-04-media-source-gap-audit.md`.
- [x] Smoke autenticado de lectura de módulos verificado el 2026-09-04 UTC:
  Productos, Clientes, Pedidos, Cotizaciones, Pagos, Marketing, Página web,
  Informes y Configuración cargaron sus datos sintéticos en staging sin errores
  de la aplicación; el recorrido no ejecutó mutaciones. La evidencia está en
  `docs/verification/2026-09-04-staging-module-read-smoke.md`. No sustituye los
  gates de mutaciones, correo, volumen, migración ni producción.
- [x] Smoke de runtime local revalidado el 2026-09-03: Worker en `8787` con
  `health=200`, sesión sin Access `401` y shell Vite en `5187` con HTTP 200;
  `/products` renderiza sus estados no autenticados sin afirmar datos guardados.
  Evidencia en `docs/verification/2026-09-03-local-runtime-smoke.md`.
- [x] Verificación integrada del workspace revalidada el 2026-09-03 después de
  la auditoría de fuentes de media: 768 pruebas/comprobaciones, estructura,
  lint, formato, typecheck, builds, Wrangler dry-run y escaneo del bundle
  aprobados. La primera ejecución dentro del sandbox fue inválida por
  `spawn EPERM`; la repetición fuera del sandbox terminó con código 0. No se
  hicieron escrituras remotas. Evidencia en
  `docs/verification/2026-09-03-workspace-check.md`.
- [x] Revalidación del workspace el 2026-09-04 después del ajuste visual
  WEB-A3: estructura, lint, formato, typecheck, 785 pruebas, manifest, build,
  Wrangler dry-run y escaneo del bundle aprobados. El gráfico conserva una
  única fila, identifica `Día` y la magnitud vertical de la serie, y mantiene
  el desplazamiento interno para rangos largos. El smoke local del shell quedó
  limitado por `Sesión no validada`; no se usaron credenciales ni se hicieron
  escrituras remotas. Evidencia en
  `docs/verification/2026-09-04-web-a3-chart-local.md`.
- [x] Revalidación del workspace el 2026-09-02 después de F8-A3, F8-A4, F8-A5,
  F8-A6 y F8-A7: estructura, lint, formato, typecheck, 763 pruebas, manifest,
  builds, Wrangler dry-run y escaneo del bundle aprobados. Los cortes cubren
  foco, navegación por teclado, Escape, restauración, asociaciones de mensajes,
  cierre seguro de mutaciones, la matriz transversal de origen, validación,
  idempotencia, revisión, auditoría y rollback, además de autenticación de
  lecturas privadas, rechazo temprano de queries no admitidas y allowlists
  exactas de respuesta, así como `Cache-Control`/`CDN-Cache-Control` sin
  almacenamiento compartido para JSON privados y binarios históricos con caché
  privada; las pruebas nuevas usan `happy-dom`, fixtures y
  SQLite efímera, sin escrituras remotas. El dry-run solo mostró el `EROFS`
  preexistente del log local. Evidencias:
  `docs/verification/2026-09-02-f8-a3-accessibility-local.md`,
  `docs/verification/2026-09-02-f8-a4-visible-controls-local.md` y
  `docs/verification/2026-09-02-f8-a5-mutation-integrity-local.md` y
  `docs/verification/2026-09-02-f8-a6-private-read-integrity-local.md` y
  `docs/verification/2026-09-02-f8-a7-private-cache-local.md`.
- [x] Corte local WEB-A1 verificado el 2026-08-27: migración aditiva `0022`,
  contratos estrictos, rutas privadas de resumen/tasa/publicación, historial
  auditable en centésimas de BsF, revisión optimista, cliente API y UI
  responsive sin mocks. Las pestañas de Analíticas y Banners quedan como
  estados explicativos; publicación real, instrumentación, R2, staging y
  producción no forman parte del corte. El pipeline suma 478 pruebas y
  mantiene el warning preexistente de Fast Refresh. Evidencia en
  `docs/verification/2026-08-27-web-a1-local.md` y decisión en
  `docs/decisions/0004-website-control-plane.md`.
- [x] Corte local WEB-A2a verificado el 2026-08-28: migración aditiva `0025`,
  contratos estrictos y rutas privadas para listar, crear, editar, activar,
  ocultar, eliminar lógicamente y reordenar banners con revisión optimista,
  idempotencia y auditoría. La pestaña Banners dejó de ser un placeholder y
  ofrece un editor y tarjetas responsive para escritorio, tablet y móvil.
  Evidencia en `docs/verification/2026-08-28-web-a2a-banners-local.md`.
- [x] Corte local F4-A2c verificado el 2026-08-30: carga multipart de la primera
  imagen del banner mediante store R2, clave generada por Worker, metadatos y
  asociación transaccional en Turso, compensación ante segunda carga y lectura
  privada con `<img>` lazy, ALT y fallback accesible. No publica URLs anónimas,
  no reemplaza/elimina binarios y no migra Supabase. Evidencia en
  `docs/verification/2026-08-30-f4a2-banner-media-local.md`.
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
- [x] Respuesta autenticada de `/api/v1/control` documentada explícitamente en
  `docs/verification/2026-08-26-control-auth-local.md`; el contrato local
  devuelve `200 { authorized: true, request_id }` y conserva `401`/`405` para
  acceso o método inválido. El smoke remoto de staging continúa separado.
- [x] Turso staging aprovisionado y enlazado al Worker (base + migraciones +
  secretos). R2 staging está habilitado y el bucket privado
  `publiex-admin-staging-private` existe; el binding y el despliegue histórico
  del Worker están comprobados. El smoke directo R2 pasó y una carga multipart
  manual confirmó el archivo y sus metadatos Turso. La lectura privada y la
  vista previa del release remoto previamente publicado están documentadas;
  el diagnóstico actual del bundle requiere una nueva promoción antes de
  repetir el smoke. Evidencia:
  `docs/verification/2026-08-30-f4a2-r2-live-smoke.md`.
- [x] Revalidación remota de solo lectura de `publiex-admin-staging-v2` el
  2026-08-29: `schema_migrations` registra `0001`–`0026`, el inventario de
  tablas esperado está presente y las tablas de negocio revisadas permanecen
  vacías. No se leyeron datos personales ni objetos binarios. Evidencia en
  `docs/verification/2026-08-29-stg-a1-migrations-readonly.md`.
- [x] Preflight R2 de solo lectura revalidado el 2026-08-30: tras habilitar R2,
  `wrangler r2 bucket list` muestra `publiex-admin-staging-private`; luego el
  binding se desplegó y se comprobó un roundtrip directo con SHA-256 en staging.
  Evidencias:
  `docs/verification/2026-08-30-r2-preflight.md`.
- [x] Promoción y smoke autenticado F4-A2 (UTC 2026-09-01): se publicó el
  Worker de staging y se verificaron portada privada, fallback y diálogo propio
  de eliminación con fixtures sintéticos. Una sesión posterior aceptó el
  selector multipart real (`multiple=false`), mostró la vista previa y confirmó
  la asociación de la imagen al producto; la eliminación dejó el tombstone
  esperado y la clave R2 ausente. Después del ajuste de lint se publicó la
  versión estable `f1810700-756f-4e36-b928-31d15044b1b0` con cron
  `*/5 * * * *`, conservando `5cb23f2a-ad3e-4901-9bb1-b072b1aeb620` como
  rollback inmediato. Evidencia en
  `docs/verification/2026-08-31-f4a2-product-media-staging-smoke.md`.
- [x] Reconciliación durable F4-A2 autorizada (UTC 2026-09-01): un Worker
  temporal con scope aislado ejecutó el cron real y el tail remoto registró
  `scanned=1`, `completed=1`, `failed=0`, `deferred=0`; el lote está acotado a
  25 tombstones y no cruza `MEDIA_BUCKET_SCOPE`. Las pruebas focales cubren
  orden estable, scopes ajenos, `delete_failed`, ausencia de binding y la
  contención de un transporte Turso no disponible (6 tests). El fixture y sus
  idempotencias/auditorías se limpiaron; los 4 tombstones preexistentes
  permanecen intactos. Una caída real de red/servicio Turso no se inyectó porque
  la configuración disponible no expone un bloqueo seguro de lecturas/escrituras.
- [x] Complemento local F5-B2f de reconciliación durable de documentos verificado
  el 2026-09-01: `document_files` selecciona tombstones por scope en orden
  estable y lote acotado, reintenta `delete_failed`, conserva el tombstone tras
  un borrado idempotente, difiere si falta R2 y el evento programado captura
  fallos de transporte. El cron del Worker ejecuta ahora los reconciliadores de
  media y PDF en paralelo; las pruebas focales usan SQLite en memoria y stores
  inyectados. Su despliegue y smoke remoto siguen pendientes y no se ejecutaron
  en este corte.
- [x] Smoke adicional de compensación/idempotencia Turso (UTC 2026-09-01):
  una conexión real a `publiex-admin-staging-v2` ejecutó el handler primero con
  un fallo controlado en el adaptador antes de persistir media y después con una
  colisión controlada de clave primaria devuelta por Turso durante la transacción.
  En ambos casos la primera carga devolvió `503`, compensó el `put` con `delete`
  y dejó cero filas huérfanas; el reintento con la misma clave creó una sola
  media `ready` y el replay no repitió el `put`. El fixture, relación,
  auditoría y clave se limpiaron. El transporte/servicio Turso y el selector
  multipart real del navegador no se interrumpieron, por lo que esos dos casos,
  junto con el selector multipart real y la reconciliación programada, cierran
  las comprobaciones implementadas de este subcorte; la indisponibilidad de
  red/servicio y el lote/migración masiva siguen fuera de alcance.
- [x] Protección de borrado activada el 2026-09-01 en
  `publiex-admin-staging-v2` y en la base histórica `publiex-admin-staging`;
  ambos recursos conservan lecturas/escrituras habilitadas.
- [x] Local contiene las migraciones base y notas de clientes, repositorio/API
  para buscar, listar, obtener, crear, editar, archivar e idempotencia, y las
  pruebas del corte servidor F3-A.
- [x] Corte local F3-A Comercial verificado el 2026-08-26: la ficha conecta
  `Resumen`, `Pedidos`, `Cotizaciones` y `Pagos` mediante consultas filtradas
  por `customer_id`, calcula métricas desde pedidos, mantiene estados de
  carga/error/vacío y aplica listados compactos responsive. La migración
  aditiva `0018_customer_commercial_indexes.sql` y el pipeline completo quedan
  en verde (394 pruebas). Evidencia en
  `docs/verification/2026-08-26-f3a-customer-commercial-local.md`.
- [x] Complemento local F3-A de contacto verificado el 2026-08-27: la acción
  `Correo` dejó de ser un toast de demostración y ahora es un enlace `mailto:`
  validado; se oculta cuando el cliente no tiene un email utilizable. La
  prueba focal y el pipeline completo quedaron en verde (482 pruebas).
  No añade proveedor ni envío automático. Evidencia en
  `docs/verification/2026-08-27-f3a-customer-email-local.md`.
- [x] Corte local Shell-A1 de búsqueda global verificado el 2026-08-27: el shell
  consulta clientes, productos, pedidos y cotizaciones con `q` validado,
  agrupa resultados, conserva estados accesibles y abre el módulo de cada
  resultado. Pedidos y cotizaciones buscan también en sus snapshots sin
  exponerlos en el resumen. Evidencia en
  `docs/verification/2026-08-27-shell-global-search-local.md`.
- [x] Complemento local Shell-A2 de selección profunda verificado el 2026-08-27:
  cada resultado entrega su identificador al shell, que abre la ficha/detalle
  correcto en Clientes, Pedidos, Cotizaciones o Productos; los registros
  inexistentes conservan estados de error y el editor de Productos reutiliza
  el registro completo sin una segunda consulta. La prueba focal y el pipeline
  completo quedan en verde (490 pruebas). El smoke autenticado remoto de
  Producto, Pedido y Cotización, además del estado sin resultados, quedó
  verificado; Clientes permanece pendiente por ausencia de registros
  autorizados. Evidencias en
  `docs/verification/2026-08-27-shell-global-search-deep-selection-local.md` y
  `docs/verification/2026-09-02-shell-search-staging-smoke.md`.
- [x] Corte local Shell-A3 de conectividad verificado el 2026-08-28: el indicador
  reacciona a `online/offline`, aborta solicitudes pendientes y evita que
  respuestas obsoletas sobrescriban el estado de una comprobación posterior.
  La prueba focal y el pipeline completo quedan en verde con 512 pruebas. No
  añade outbox local ni reintenta mutaciones automáticamente. Evidencia en
  `docs/verification/2026-08-28-shell-connectivity-local.md`.
- [x] Corte local Shell-A4 de mutaciones sin conexión verificado el 2026-08-28:
  una guardia común bloquea todas las escrituras del cliente cuando
  `navigator.onLine` es falso, no crea una cola local ni confirma cambios, y
  convierte una caída durante `fetch` en un error `OFFLINE` accionable cuando el
  navegador confirma la pérdida de red. Clientes de Clientes, Productos,
  Cotizaciones, Pedidos, Pagos, Marketing, Configuración, Página web e imágenes
  quedan cubiertos; las vistas conservan el borrador y ofrecen reintento
  explícito. Evidencia en
  `docs/verification/2026-08-28-shell-mutation-guard-local.md`.
- [x] Corte local de observabilidad allowlisted verificado el 2026-08-28: el
  evento `payment.ves_remainder` incluye `request_id` y solo campos internos
  explícitos, sin PII ni payloads. La suite del Worker queda en 188 pruebas y
  el pipeline integrado en 513. Retención, consulta y alertas de Workers Logs
  siguen como decisión por entorno. Evidencia en
  `docs/verification/2026-08-28-observability-local.md`.
- [x] Corte local F4-A1b de gestión de metadatos de imágenes verificado el
  2026-08-28: rutas privadas para listar, reordenar, cambiar portada, actualizar
  ALT y eliminar lógicamente; idempotencia en mutaciones, errores uniformes,
  repositorio transaccional y gestor responsive integrado en el editor de
  Productos. No sube binarios ni crea binding/bucket R2. Evidencia en
  `docs/verification/2026-08-28-f4a1b-product-media-api-ui-local.md`.
- [x] Corte local F4-A2b verificado el 2026-08-30: el Worker ofrece lectura
  privada autenticada del binario asociado a un producto, valida la relación
  activa antes de consultar R2 y responde con MIME, `nosniff`, ETag y caché
  privada. El editor renderiza la imagen con carga diferida, ALT y fallback de
  error sin exponer `r2_key`. El pipeline local aprobó 637 comprobaciones; la
  lectura remota de una versión previa quedó documentada por separado y debe
  repetirse después de promover este corte. Evidencias en
  `docs/verification/2026-08-30-f4a2-private-media-preview-local.md` y
  `docs/verification/2026-08-30-f4a2-r2-live-smoke.md`.
- [x] Seguimiento local F4-A2 del 2026-08-31: el listado administrativo de
  Productos incluye la portada mediante metadatos seguros y URL privada de
  contenido, conserva fallback accesible y el gestor de imágenes usa un
  diálogo propio para confirmar eliminaciones, sin `window.confirm`. Se
  verificaron pruebas de contrato, Worker y UI, typecheck, lint, formato,
  build y detector visual. La promoción y el smoke remoto acotado confirmaron
  la portada privada, el fallback, el diálogo propio y la limpieza del fixture;
  la carga multipart del selector real, banners y fallos remotos siguen fuera
  del subcorte. Evidencias en
  `docs/verification/2026-08-31-f4a2-product-list-media-confirmation-local.md`,
  `docs/verification/2026-08-31-f4a2-product-list-media-remote-diagnostic.md` y
  `docs/verification/2026-08-31-f4a2-product-media-staging-smoke.md`.
- [x] Corte local de rutas profundas del administrativo verificado el
  2026-08-31: `/products` y las rutas administrativas principales cargan el
  módulo correcto al abrirse directamente; la navegación actualiza el path y
  atrás/adelante restaura el estado. `/catalog` permanece reservado para el
  catálogo público transitorio. No cambia contratos, datos ni servicios
  externos. Evidencia en
  `docs/verification/2026-08-31-admin-deep-links-local.md`.
- [x] Corte local del selector visual compartido verificado el 2026-08-31:
  Productos, Pagos, Informes y la selección de método en Configuración usan un
  combobox/listbox de Publiex con teclado,
  cierre explícito, estados accesibles y targets táctiles de 44 px, sin mostrar
  el menú nativo del navegador. El `<select>` oculto conserva compatibilidad de
  formulario. No cambia contratos ni servicios externos. Evidencia en
  `docs/verification/2026-08-31-ui-select-listbox-local.md`.
- [x] Corte local de confirmaciones UI del 2026-08-31: Página web y Banners
  sustituyen las confirmaciones nativas para guardar la tasa, eliminar banners
  y retirar media por un `Modal` propio con consecuencia explícita, cancelar,
  confirmación y bloqueo durante la mutación. Productos mantiene el mismo
  patrón. No cambia contratos ni servicios externos. Evidencia en
  `docs/verification/2026-08-31-ui-confirmation-dialogs-local.md`.
- [x] Corte local MKT-A2 de vista previa de audiencia verificado el 2026-08-28:
  contrato estricto, filtros combinables de inactividad/gasto/pedidos,
  agregación server-side desde clientes y pedidos, fecha de corte del servidor,
  paginación, autenticación, errores uniformes, cliente API y UI responsive sin
  `select` nativo ni envío de correo. No persiste segmentos, no envía campañas,
  no integra proveedor ni atribución comercial. El pipeline completo queda en
  verde con 501 pruebas. Evidencia en
  `docs/verification/2026-08-28-mkt-a2-audience-local.md`.
- [x] Corte local MKT-A3 de persistencia de segmentos verificado el 2026-08-28:
  migración aditiva `0023`, filtro normalizado en campañas, resolución completa
  server-side al crear/actualizar y snapshots de destinatarios válidos en
  `campaign_recipients`, con compatibilidad para borradores `all`/`manual` y
  selección desde la vista previa. No incluye proveedor, outbox, consentimiento,
  envío, atribución, R2, staging ni producción. El pipeline completo queda en
  verde con 505 pruebas. Evidencia en
  `docs/verification/2026-08-28-mkt-a3-segment-snapshots-local.md` y decisión en
  `docs/decisions/0007-marketing-segment-snapshots.md`.
- [x] Subcorte local MKT-A4a verificado el 2026-08-28: contratos internos del
  Worker para `EmailProvider`, mensajes, resultados, consentimiento explícito y
  metadatos de outbox, con validadores estrictos. El pipeline completo queda en
  verde con 509 pruebas. No crea tablas, no persiste outbox/consentimiento, no
  configura proveedor ni envía correo. Evidencia en
  `docs/verification/2026-08-28-mkt-a4a-email-contract-local.md` y decisión en
  `docs/decisions/0008-marketing-email-contract.md`.
- [x] Corte local MKT-A5 verificado el 2026-08-28: migración aditiva `0026`,
  contrato estricto y rutas privadas para listar, crear, editar, activar,
  desactivar y archivar plantillas de correo. Las mutaciones usan
  `Idempotency-Key`, `ETag`/`If-Match`, revisión optimista y auditoría; la UI
  ofrece tarjetas y editor responsive, estados de carga/error/vacío y acción
  `Usar en campaña` sin enviar mensajes. El pipeline completo queda en verde
  con 580 pruebas. No incluye proveedor, credenciales, envío, R2, staging ni
  producción. Evidencia en
  `docs/verification/2026-08-28-mkt-a5-templates-local.md`.
- [x] Corte local MKT-A6 verificado el 2026-08-28: contrato estricto,
  agregación server-side y ruta privada `GET /api/v1/marketing/campaigns/{id}/results`
  para resumir destinatarios en cola, en proceso, enviados, con error y no
  preparados, además de eventos aceptados y fallos del outbox. Marketing añade
  un panel responsive de resultados con estados de carga, error/reintento y
  última actividad. No integra proveedor real, respuesta/compra atribuida,
  staging, R2 ni producción. El pipeline local queda en verde con 585 pruebas.
  Evidencia en `docs/verification/2026-08-28-mkt-a6-results-local.md`.
- [x] Corte local PUB-A2 verificado el 2026-08-28: `/catalog` ofrece una vista
  pública aislada con búsqueda, categorías, cuadrícula responsive, detalle por
  `slug`, variantes, ofertas, carrito persistente, conversión USD/BsF y consulta
  por WhatsApp. Conserva estados de carga, vacío, error, desconexión y producto
  inexistente, sin tocar `/` ni exponer credenciales. Las imágenes usan las URLs
  del contrato cuando existan y muestran `Imagen pendiente` mientras R2 no esté
  integrado. No incluye checkout, pago, R2, despliegue ni cutover. Evidencia en
  `docs/verification/2026-08-28-pub-a2-catalog-ui-local.md`.
- [x] Corte local PUB-A3 verificado el 2026-08-29: `/catalog` se alinea
  visualmente con la referencia pública `CatalogoPubliex` (cabecera de marca,
  banner/carrusel, búsqueda y categorías, cuadrícula, detalle con galería,
  carrito flotante y pie de página), conserva los estados públicos y se revisó
  en escritorio y 393 px sin overflow horizontal. No toca `/`, contratos del
  Worker, Supabase, R2, Turso ni despliegues. El banner usa un fallback de marca
  y portadas públicas cuando existen; la integración de banners administrables y
  media R2 queda pendiente. Evidencia en
  `docs/verification/2026-08-29-pub-a3-catalog-public-parity-local.md`.
- [x] Corte local PUB-A4 verificado el 2026-08-30: el Worker expone
  `GET /api/v1/catalog/banners` con allowlist pública y filtra banners por
  actividad, eliminación lógica, producto visible y categoría activa. `/catalog`
  consume la ruta, conserva CTA seguros y vuelve al carrusel anterior si el
  endpoint falla o no tiene datos. No crea ni conecta R2, no toca `/`, no cambia
  la web actual y no se despliega. Evidencia en
  `docs/verification/2026-08-30-pub-a4-public-banners-local.md`.
- [x] Corte local CUS-A1 verificado el 2026-08-30: la lista de clientes recibe
  `order_count`, `total_spend_minor`, `balance_minor` y `last_purchase_date`
  agregados desde `orders` por `customer_id`. La UI dejó de mostrar ceros o
  guiones fijos, conecta las pestañas de saldo/inactividad con esos datos y
  conserva columnas alineadas en escritorio y tarjetas compactas en móvil. No
  expone dirección ni otros campos de la ficha, no añade migraciones y no toca
  staging, R2 ni la web pública. Evidencia en
  `docs/verification/2026-08-30-cus-a1-customer-metrics-local.md`.
- [x] Corte local CUS-A2 verificado el 2026-08-30: la lista de Clientes admite
  filtros server-side combinables de saldo, inactividad (3/6/12 meses o fecha
  personalizada), gasto mínimo y pedidos mínimos. El contrato rechaza claves
  desconocidas/duplicadas, fechas imposibles y umbrales fuera de rango; el
  repositorio aplica las mismas métricas agregadas y la UI ofrece chips,
  controles accesibles y composición responsive sin `<select>` nativo. No
  persiste preferencias, no añade migraciones y no toca staging, R2 ni la web
  pública. Evidencia en
  `docs/verification/2026-08-30-cus-a2-customer-filters-local.md`.
- [x] Corte F6-A Dashboard verificado localmente el 2026-08-26 y con smoke
  autenticado en staging el 2026-09-01/02: contrato estricto, consultas
  server-side agregadas desde Turso, ventas diarias completas, pedidos
  pendientes, alertas explicables, actividad y oportunidades. Admin UI consume
  el cliente API sin fixtures, conserva estados de carga/error/vacío, reintento
  y moneda USD/VES. El eje mensual conserva una barra por día y marca semanas
  en 1/7/14/21/28 más el último día real del mes, sin duplicar el 28 en febrero.
  Una prueba de integración con SQLite y todas las migraciones compara las
  métricas contra consultas de control independientes. F6-A1 verifica los
  destinos de las acciones rápidas, incluido el intent de alta directa de
  cliente, y conserva carga/error/cancelación en los formularios existentes;
  una prueba adicional cubre el payload de alta y la recarga posterior a través
  del cliente API. La persistencia extremo a extremo de esas escrituras y la
  validación con un conjunto de datos más amplio siguen pendientes. No incluye informes,
  marketing ni analítica de visitas.
  Evidencias en
  `docs/verification/2026-08-26-dashboard-local.md`,
  `docs/verification/2026-08-30-dashboard-weekly-axis-local.md` y
  `docs/verification/2026-09-02-dashboard-staging-smoke.md` y
  `docs/verification/2026-09-02-dashboard-query-control-local.md` y
  `docs/verification/2026-09-02-dashboard-quick-actions-local.md`.
- [x] Corte local ORD-R1 verificado el 2026-09-02: el listado y el detalle de
  Pedidos piden confirmación explícita antes de marcar `Hecho`; `Ahora no`
  conserva la mutación existente, `Cancelar` no cambia el pedido y `Enviar
  ahora` permanece deshabilitado mientras no exista delivery transaccional.
  Durante el guardado el diálogo queda bloqueado y un fallo deja la opción
  reintentable sin sacar el pedido de `pending`.
  ORD-R2 queda documentado como decisión pendiente sobre outbox, plantilla,
  destinatario, remitente y regla de consentimiento; no se habilita delivery.
  `docs/decisions/0017-order-done-notice.md`.
  No añade proveedor, endpoint, migración, outbox ni llamada externa. Evidencia:
  `docs/verification/2026-09-02-order-done-reminder-local.md`.
- [x] Corte local F6-B Informes verificado el 2026-08-26: contrato estricto,
  filtros, consultas server-side de ventas/productos/clientes/pagos, agregación
  de clientes sin duplicar líneas, ruta privada y preview responsive sin
  fixtures. La exportación se cerró en F6-C; el smoke autenticado de las cuatro
  categorías y sus controles CSV/XLSX/PDF pasó en staging el 2026-09-01/02.
  Evidencia local en `docs/verification/2026-08-26-reports-local.md` y remota en
  `docs/verification/2026-09-02-reports-export-staging-smoke.md`.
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
- [x] Corte local F2 residual verificado el 2026-08-27: contrato uniforme
  `ApiErrorBody` con incidencias opcionales por `field`/`rule`, allowlists y
  límites; `errorResponse` del Worker filtra mensajes e incidencias y el
  dashboard comunica errores de query accionables sin SQL, PII ni tokens.
  Evidencia en `docs/verification/2026-08-27-f2-error-contract-local.md` y
  decisión en `docs/decisions/0005-api-error-contract.md`.
- [x] Complemento local F2/SYS de bloqueo de mutaciones sin conexión verificado
  el 2026-08-28: las escrituras del navegador se detienen antes de la red y
  muestran un mensaje que no confunde fallo de red con guardado. Las claves de
  idempotencia siguen siendo responsabilidad de cada cliente; el reintento
  explícito vuelve a ejecutar el flujo normal al recuperar la conexión. No se
  añadió outbox, reintento automático ni almacenamiento local.
  Evidencia en `docs/verification/2026-08-28-shell-mutation-guard-local.md`.
- [x] Corte local de observabilidad técnica verificado el 2026-08-28: evento
  allowlisted `payment.ves_remainder` con `request_id`, sin PII ni payloads.
  La retención, consulta, exportación y alertas del servicio administrado siguen
  sujetas a la configuración y plan de cada entorno. Evidencia en
  `docs/verification/2026-08-28-observability-local.md`.
- [x] Workers Logs nativos habilitados únicamente en staging el 2026-09-01/02,
  con `head_sampling_rate: 1` (100 %), sin alertas, Logpush, OpenTelemetry ni
  destinos externos. Producción y los bindings de datos permanecen intactos.
  Evidencia en `docs/verification/2026-09-02-f2-workers-logs-staging.md` y
  decisión en `docs/decisions/0015-workers-logs-staging.md`.

- [x] Corte local F5-B2a verificado el 2026-08-26: contratos y validadores
  estrictos de pagos, migraciones aditivas `0015_payments` y
  `0016_business_events_payment`, repositorio transaccional con pagos USD/VES,
  snapshot de tasa, saldo entero, idempotencia, auditoría y eventos. Pasan
  14 pruebas nuevas y 355 en el pipeline completo; formato, typecheck, build,
  estructura y escaneo de bundle quedan en verde. El warning de lint restante
  es preexistente en `CustomerDetailPage.tsx`. Evidencia en
  `docs/archive/payments-f5b2a/F5-B2a-results.md`; diff en
  `docs/archive/payments-f5b2a/F5-B2a-diff.md`.

- [x] Corte local F5-B2b verificado el 2026-08-26: rutas HTTP privadas de
  métodos activos, listado por pedido, snapshot de saldo y alta idempotente de
  pagos; cliente API tipado, `request_id`, `ETag` y allowlist de errores seguros.
  Pasan 20 pruebas del Worker, 5 del cliente API y 366 en el pipeline completo;
  lint, formato, typecheck, estructura, build con Wrangler dry-run y escaneo de
  bundle quedan en verde. No incluye UI, recibo, PDF ni despliegue. Evidencia en
  `docs/archive/payments-f5b2b/F5-B2b-results.md`; diff en
  `docs/archive/payments-f5b2b/F5-B2b-diff.md`.

- [x] Corte local F5-B2c verificado el 2026-08-26: integración de métodos,
  pagos por pedido y saldo en el detalle; panel responsive, registro USD/VES con
  tasa y dos decimales, idempotencia, errores seguros y estados de carga,
  reintento, vacío y sin métodos. La conversión VES conserva escala y residuo,
  y el listbox mantiene foco y cierre accesible. Pasan 6 pruebas UI nuevas;
  el pipeline completo suma 374 (188 admin-ui y 137 api-worker), con lint,
  formato, typecheck, estructura, build con Wrangler dry-run, preview HTTP y
  escaneo de bundle en verde. `PaymentsPage` global conserva fixtures porque
  todavía no existe su endpoint de listado.
  Evidencia en `docs/archive/payments-f5b2c/F5-B2c-results.md`; diff en
  `docs/archive/payments-f5b2c/F5-B2c-diff.md`.

- [x] Corte local F5-B2d verificado el 2026-08-26: contrato y validadores del
  listado global privado de Pagos, filtros server-side por moneda/método/fechas,
  paginación estable, cliente API tipado y `PaymentsPage` sin fixtures con
  estados de carga, error/reintento, vacío y responsive. Se retiraron los
  fixtures y el modal antiguo sin referencias. Pasan 3 pruebas focales y 381
  en el pipeline completo; estructura, lint (solo warning preexistente),
  formato, typecheck, build con Wrangler dry-run y escaneo del bundle quedan en
  verde. La UI local no presenta overflow horizontal a 1280×720; el runtime
  disponible no permitió un viewport móvil programático, por lo que no se
  afirma smoke autenticado ni despliegue. Evidencia en
  `docs/archive/payments-f5b2d/F5-B2d-results.md`; diff en
  `docs/archive/payments-f5b2d/F5-B2d-diff.md`.

- [x] Corte local F5-B2e verificado el 2026-08-26: contrato y guards estrictos
  de recibos, migración aditiva `0017_receipts`, snapshot inmutable de pedido,
  secuencia independiente, idempotencia, validación de pago perteneciente,
  auditoría y rutas privadas `GET/POST /orders/{id}/receipts`. El detalle de
  pedido abre un preview con logo, dirección opcional, columnas numéricas
  alineadas, totales/saldo y acción `Imprimir / PDF`. Pasan 24 pruebas de
  contrato, 10 de dominio, 17 de UI, 193 de Admin UI y 142 del Worker (386 en
  total); estructura, lint (solo warning preexistente), formato, typecheck,
  build con Wrangler dry-run y escaneo de bundle quedan en verde. El navegador
  local confirmó el shell no autenticado sin overflow a 1280×720; no se afirma
  smoke autenticado ni apertura end-to-end del preview porque la sesión local
  no estaba validada. Evidencia en `docs/archive/payments-f5b2e/F5-B2e-results.md`; diff
  en `docs/archive/payments-f5b2e/F5-B2e-diff.md`.
- [x] Smoke autenticado remoto F5-B2c/e ejecutado el 2026-09-01/02: el pedido
  sintético `00001` aceptó un pago USD completo, recalculó saldo `$0.00`, apareció
  en el listado global y filtrado por USD, y abrió el recibo con descarga PDF
  bajo demanda. El pedido se llevó a `Entregado`; no se ofreció persistencia del
  PDF ni aparecieron errores de consola/overflow móvil. El fixture permanece
  identificado como sintético porque el contrato no expone borrado de pedidos o
  pagos. Evidencia en
  `docs/verification/2026-09-02-f5b2c-e-payment-receipt-staging-smoke.md`.

- [x] Complemento local F5-B2f-PDF verificado el 2026-08-28: el recibo usa su
  snapshot inmutable para generar un PDF 1.4 en formato A4, con columnas
  numéricas alineadas, paginación, pie de documento, nombre de archivo
  sanitizado y descarga desde el navegador. El logo enviado se intenta cargar
  como imagen y existe un fallback vectorial determinista; ningún binario se
  guarda en Turso ni se sube a R2. La prueba focal cubre contenido, rutas en
  nombres, recibos de varias páginas y el límite fuera de navegador; el
  pipeline integrado queda en 568 pruebas. Este complemento no cierra la
  persistencia online del artefacto ni la selección de portada R2. Evidencia en
  `docs/verification/2026-08-28-f5b2f-pdf-local.md`.

- [x] Complemento local F5-B2g-PDF verificado el 2026-08-31: el detalle de una
  cotización abre una vista previa responsive y genera un PDF A4 determinista
  desde su snapshot inmutable. Conserva logo/fallback, cliente, vigencia,
  estado, líneas con cantidad y ejes monetarios alineados, descuentos, IVA,
  total, dirección y condiciones; ofrece exportación, impresión y enlaces de
  contacto cuando existen datos válidos. Sus acciones usan una distribución
  estable en escritorio, tablet y móvil. No persiste el artefacto ni consulta
  R2. Evidencia en
  `docs/verification/2026-08-31-f5b2g-quote-pdf-local.md`.

- [x] Subcorte local F5-B2f-online verificado el 2026-08-31 (flujo histórico,
  sustituido para nuevas cargas por F5-B2f-PDF-on-demand): migración aditiva
  `0027_document_files`, contrato seguro, carga multipart mediada por Worker,
  checksum, idempotencia, compensación ante fallo, persistencia de metadata en
  Turso, lectura privada y limpieza posterior al commit en R2. Recibos y
  presupuestos ofrecen **Guardar en documentos** desde su snapshot inmutable.
  La clave R2 nunca se devuelve al navegador. No se aplicó la migración remota,
  no se desplegó esta versión y la selección de portada queda separada.
  Evidencia en
  `docs/verification/2026-08-31-f5b2f-online-document-files-local.md`.

- [x] F5-B2f-PDF-on-demand implementado localmente el 2026-09-01: cotizaciones
  y recibos conservan sus datos/snapshots en Turso, generan el PDF solo al
  descargar o imprimir y no muestran persistencia de documentos. El POST de
  nuevas cargas responde `410 DOCUMENT_PERSISTENCE_DISABLED` antes de leer
  multipart, tocar R2 o escribir Turso. La tabla `0027_document_files` y las
  rutas de lectura/retirada quedan como compatibilidad temporal para artefactos
  históricos; su inventario y purga remota son un gate separado. Evidencia en
  `docs/verification/2026-09-01-f5b2f-pdf-on-demand-local.md`.

- [x] Complemento local F5-B2h verificado el 2026-08-31: el preview de
  presupuestos lista la media privada en estado listo de los productos incluidos, permite
  seleccionar hasta cuatro referencias y admite un archivo de imagen temporal
  autorizado. Exportar o guardar el PDF añade una segunda página A4 de
  referencias; fallos de carga se omiten sin invalidar el documento principal.
  La selección no se persiste como media de catálogo ni cambia el snapshot.
  Evidencia en `docs/verification/2026-08-31-f5b2h-quote-reference-images-local.md`.

- [x] Corte local F5-B2i verificado el 2026-09-02: los previews de presupuestos
  y recibos facilitan la entrega manual por WhatsApp solo con teléfono válido.
  En navegadores compatibles comparten el PDF temporal con `navigator.share`;
  el fallback descarga ese mismo resultado y abre `wa.me` con mensaje
  prellenado. La cancelación no abre ni descarga, y no se añade API, proveedor,
  persistencia, esquema ni Worker. Evidencia en
  `docs/verification/2026-09-02-f5b2i-whatsapp-document-share-local.md`.

- [x] Complemento local de alineación de listados verificado el 2026-08-31:
  Clientes, Pedidos, Cotizaciones, Pagos, Categorías y campañas de Marketing
  comparten separaciones proporcionales, una columna de acciones contenida y
  controles alineados al extremo en escritorio. Tablet y móvil conservan sus
  tarjetas etiquetadas y targets táctiles. Banners, Plantillas, staging y el
  smoke autenticado siguen pendientes. Evidencia en
  `docs/verification/2026-08-31-list-alignment-local.md`.
- [x] Corrección focal de alineación de Cotizaciones y Pedidos verificada
  localmente el 2026-09-03: los encabezados `Total` y `Acciones` comparten el
  eje derecho de sus valores y la cantidad de productos permanece junto a
  `línea(s)` en escritorio, con reflujo etiquetado en móvil. Pruebas focales,
  build, lint, formato y detector visual pasaron; el smoke local de filas con
  datos requiere una API autenticada y no implicó despliegue. Evidencia:
  `docs/verification/2026-09-03-list-alignment-quotes-orders-local.md`.

- [x] Corrección focal de la ficha comercial verificada localmente el
  2026-09-04: los encabezados `Total`/`Monto` y `Acciones` de Pedidos,
  Cotizaciones y Pagos comparten el eje derecho de sus valores y los botones
  se mantienen contenidos al extremo de su columna. El reflujo móvil existente
  no cambia. El pipeline completo pasó 779 pruebas, formato, lint, typecheck,
  build, Wrangler dry-run y escaneo del bundle; el smoke autenticado de filas
  reales y staging quedan fuera de este corte. Evidencia:
  `docs/verification/2026-09-04-customer-commercial-alignment-local.md`.

**Gate WEB-A4 cerrado:** conexión de la fuente técnica de tráfico
de Cloudflare Web Analytics en staging. WEB-A3 y el adaptador local WEB-A4 ya
están cerrados: el gráfico conserva una sola fila, muestra el día en horizontal
y la cantidad en vertical, mantiene las visitas como `No disponible` sin
configuración y cambia a una serie técnica únicamente cuando el Worker obtiene
datos confirmados. El gate remoto WEB-A4 quedó cerrado el 2026-09-08: la
propiedad, permisos, esquema RUM y respuesta autenticada fueron confirmados en
staging, con 2 visitas y 2 vistas de página observadas. El adaptador usa
GraphQL server-side y no expone credenciales. F4-A2,
F5-B2f-online y la reconciliación de media quedan como gates remotos/históricos
independientes; el lote de migración de archivos, la política pública y la
atribución comercial siguen pendientes. Evidencia del gate en
`docs/verification/2026-09-08-web-a4-staging-smoke.md` y del corte local en
`docs/verification/2026-09-04-web-a4-cloudflare-analytics-local.md`.
La revalidación local del 2026-09-07 corrigió además el reloj inyectado del
registro público, que podía dejar los eventos fuera del rango en pruebas
posteriores; estructura, lint, formato, typecheck, 785 pruebas, build,
Wrangler dry-run y escaneo del bundle quedaron verdes. Evidencia en
`docs/verification/2026-09-07-web-a4-deterministic-clock-local.md`.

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
- [x] **F5-G1 — Trazabilidad comercial local:** un fixture efímero recorre por
  HTTP privado cliente y producto/variante, cotización, conversión idempotente
  a pedido, pagos parcial/final, solicitud de corte, `Hecho`, `Entregado` y
  recibo. Un handler nuevo confirma que los snapshots de cliente, catálogo,
  importes y origen de cotización sobreviven a recargas y a cambios posteriores
  del catálogo; el reintento no duplica conversión ni pagos. Los controles SQL
  confirman eventos, saldo cero y `document_files = 0`, por lo que no se guarda
  ningún PDF. No añade migraciones, datos remotos ni despliegues. Evidencia:
  `docs/verification/2026-09-02-f5-g1-commercial-traceability-local.md`.
- [x] **F5-G2 — Gate responsive comercial local:** la prueba focal recorre en
  viewport móvil pedido, pago, `Hecho`, `Entregado` y recibo; el preview de
  cotización se comprueba también en escritorio y móvil. Se verifican estados
  offline con reintento, snapshots visibles, foco/decisiones del aviso previo,
  controles táctiles, tablas etiquetadas y contención de overflow; no se guarda
  ningún PDF ni se invoca un proveedor. Suite admin: 355 pruebas; workspace:
  742 pruebas más el manifest. Evidencia:
  `docs/verification/2026-09-02-f5-g2-commercial-responsive-local.md`.
- [x] Decisión F4/STG-A1 aprobada por delegación del dueño: resolver el drift de
  `0011_product_media.sql` mediante reemplazo blue/green de staging. La base
  `publiex-admin-staging` se conserva intacta como rollback; Luna `max`
  endurecerá primero el runner y preparará un migrador reproducible, y el gate
  remoto creará `publiex-admin-staging-v2` desde `0001`–`0026`. Decisión en
  `docs/decisions/0010-staging-migration-0011-drift.md`. No se creó todavía la
  base v2 ni se cambió Worker, secreto o recurso R2.
- [x] Revalidación remota de STG-A1 en solo lectura el 2026-08-29: staging no
  cambió desde el preflight; conserva `0001`–`0014`, el checksum divergente de
  0011, `media_objects=1`, `product_media=0` y `products=3`. El gate continúa
  detenido hasta que el dueño apruebe una estrategia de reconciliación. La
  consulta de ramas no devolvió ramas hijas para ensayar el cambio.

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
- [x] Revalidar el snapshot histórico en modo solo lectura el 2026-08-28:
  integridad estructural sin fallos; permanecen advertencias de drift en
  variantes, imágenes/objetos y keywords que deben reconciliarse antes de una
  migración nueva. Evidencia:
  `docs/verification/2026-08-28-catalog-snapshot-validation.md`.
- [x] Aprobar Cloudflare R2 para imágenes y banners.
- [x] Aprobar aplicación web online y retirar SQLite/local-first del objetivo V1.
- [x] Aprobar cuenta personal para staging y cuenta empresarial para producción.
- [x] Actualizar documentación raíz y registrar ADR del cambio.
- [x] Entregar propuesta del spike online en
  `docs/spikes/online-platform-architecture.md`.
- [x] Incorporar de forma controlada logos, PDF y assets de referencia al repo.
  `docs/references/README.md` inventaría el PDF de presupuesto, los logos de
  Publiex y las capturas de shell; no contiene credenciales, backups ni datos
  personales sin sanitizar.
- [x] Verificar flujos actuales de WhatsApp, PDF, uploads y analítica como
  baseline antes de reemplazarlos. La auditoría de la web y el walkthrough QA
  registran el comportamiento observado, sus límites y los flujos que deben
  revalidarse con acceso controlado antes del cutover.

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
- [x] Definir web pública y administrativo como dos despliegues independientes,
  con mismo origen frontend/API dentro de cada aplicación y Access solo en el
  administrativo.

### Seguridad

- [x] Access OTP quedó implementado en staging como baseline histórica y
  rollback; el login normal V1 fue sustituido por Auth0 Universal Login con
  BFF del Worker.
- [x] Definir controles de origen, expiración/revocación del proveedor y
  política deny-by-default; los roles internos quedan para un corte posterior.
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
- [x] Añadir observabilidad allowlisted sin PII y manejo uniforme de errores en
   el alcance local. Workers Logs nativos quedan habilitados en staging al 100 %;
   la retención efectiva y cualquier exportación/alerta siguen siendo decisiones
   separadas por entorno.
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
  archivo, notas, contacto y resumen de métricas están implementados en local;
  CRUD base y contacto tienen verificación de staging, pero faltan smoke
  autenticado del resumen comercial y la cobertura completa de tabs persistidos.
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

> Reconciliación 2026-08-28: F5-A1a/F5-B2a ya cubren dinero exacto, tasas,
> redondeo y saldo en los flujos de cotización/pago; Shell-A3/Shell-A4 cubren
> conectividad y bloqueo de mutaciones sin red. Estas casillas permanecen
> abiertas porque el gate exige evidencia transversal de todos los módulos y
> smoke autenticado, no solo pruebas focales de los cortes indicados.

## Fase 4 — R2, imágenes y banners

- [x] Crear esquema de metadatos para objetos, posición, portada y borrado
  mediante `0011_product_media`; el contrato y repositorio están verificados
  localmente y el esquema remoto se conserva bajo sus gates propios.
- [x] Definir rutas `products/`, `banners/` y `documents/` en los contratos y
  adaptadores del Worker; la política de entrega pública de imágenes sigue
  separada del administrativo.
- [x] Definir e integrar la política pública de media: bucket R2 privado
  compartido por entorno, proxy same-origin de solo lectura, validación de
  entidad/scope/MIME y `ETag`/`304`; no se exponen `r2_key` ni URLs del bucket.
  Decisión `docs/decisions/0014-public-media-delivery.md`.
- [ ] Completar optimización de imagen; los límites de 5 MiB, MIME, dimensiones,
  nombres y checksum ya están implementados y verificados, pero el formato de
  salida/transcodificación requiere una decisión de infraestructura pendiente.
- [x] Implementar carga segura, checksum, reordenamiento, portada y eliminación
  coordinada; el código local y el smoke de staging cubren el flujo, mientras
  la migración del inventario legado permanece en su gate independiente.
- [x] Implementar gestión de banners desde el administrativo en local: CRUD,
  orden, carga de la primera imagen en R2 privado, preview autenticado y ciclo
  de vida coordinado de reemplazo/retirada. La migración y publicación pública
  permanecen en los cortes siguientes.
- [x] Crear manifest reproducible de objetos y reporte de faltantes mediante
  `scripts/export-inventory/create-manifest.mjs`; el corte es local, no copia
  binarios ni sustituye el backup o la reconciliación de la fuente.
- [x] Preparar un plan determinista de lote R2 mediante
  `scripts/export-inventory/create-batch-plan.mjs`; el mapping, el scope de
  staging, la clave final y el checksum se revisan antes de cualquier copia.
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
- [x] Permitir elegir imagen lista del producto/R2 o archivo autorizado temporal
  para presupuesto en el preview local; la selección no se persiste como media.
- [x] Facilitar compartir manualmente presupuesto y recibo por WhatsApp desde el
  preview, generando el PDF bajo demanda y sin persistirlo en la aplicación.
- [ ] Verificar todos los flujos en escritorio y móvil.

Gate:

- [ ] Quote → order → payment → done → delivered conserva trazabilidad.
- [ ] Cambiar catálogo/tasa no altera documentos históricos.
- [ ] PDF y recibo respetan logo, columnas y paginación aprobados.

## Fase 6 — Dashboard, informes, marketing y analítica

- [x] Implementar dashboard operativo y métricas verificables; el corte local,
  el fixture amplio F6-A3 y el smoke autenticado de lectura/navegación en
  staging están cerrados. Las acciones de escritura y los smokes de volumen
  remoto conservan su gate.
- [x] Implementar informes de ventas, productos, clientes y pagos; previews y
  controles CSV/XLSX/PDF quedaron verificados localmente y en staging con el
  fixture sintético.
- [x] F6-B2 añade un fixture sintético amplio con varios meses, estados,
  clientes activos/inactivos, variantes, descuentos, saldos y pagos USD/VES.
  Las cuatro categorías se comparan con controles SQL independientes y se
  verifica que CSV/XLSX conserven las mismas filas visibles. La validación con
  datos reales de negocio a mayor escala y la carga siguen pendientes.
- [ ] Implementar campañas, destinatarios, respuesta y compra atribuida.
- [ ] Integrar Cloudflare Web Analytics para visitas y rendimiento.
- [x] WEB-A3 instrumenta localmente los eventos comerciales confirmados
  `add_to_cart` y `whatsapp_checkout` en Turso, con snapshots mínimos,
  idempotencia por `event_id`, agregaciones diarias/rankings y panel responsive.
  Visitas técnicas continúan separadas y se muestran como no disponibles hasta
  conectar Cloudflare Web Analytics. Evidencia:
  `docs/verification/2026-09-04-web-a3-analytics-local.md`; revisión visual de
  rangos y ejes en `docs/verification/2026-09-04-web-a3-chart-local.md`.
- [x] WEB-A4 deja localmente preparado el adaptador server-side opcional para
  Cloudflare Web Analytics: consulta diaria RUM limitada al rango de 1–31 días,
  `sum.visits` para visitas y `count` para vistas de página, relleno de días sin
  datos, timeout de 4 s y estados `not_configured`/`unavailable`/`ok`. El
  contrato mantiene `traffic.daily` separado de `commerce.daily`, y la UI usa
  la serie técnica solo con datos confirmados; sin configuración conserva el
  fallback comercial y `No disponible`. Tests, pipeline y revisión responsive
  con un fixture sintético pasaron localmente. La propiedad, token, permisos y
  smoke remoto siguen pendientes. Evidencia:
  `docs/verification/2026-09-04-web-a4-cloudflare-analytics-local.md`.
- [ ] Completar email online con proveedor real, baja, rebotes y métricas de
  entrega; el despacho Gmail de staging, sus reintentos y el smoke controlado
  ya están cerrados en MKT-A4d.
- [x] Implementar exportes PDF/XLSX/CSV según corresponda; la generación es
  bajo demanda y el smoke autenticado de controles por categoría quedó cerrado.

Gate:

- [ ] Cada métrica coincide con consultas de control.
- [ ] Visitas técnicas y conversiones comerciales están diferenciadas.
- [ ] Ninguna campaña se envía sin confirmar destinatarios.

## Fase 7 — Migración ensayada y producción empresarial

- [ ] Generar backup completo de Supabase y manifest de Storage.
- [x] Transformar Supabase → Turso staging con reporte de excepciones; el
  importador transaccional terminó en `publiex-admin-staging-v2` el 2026-09-08.
- [x] Copiar Storage → R2 staging y verificar checksums; 134/134 objetos fueron
  comprobados bajo `migration-20260908/`.
- [ ] Comparar catálogo, tasa, banners, carrito, WhatsApp, PDF y analítica.
- [x] Extraer y adaptar `/catalog` hacia `Alegark/CatalogoPubliex`, conservando
  la identidad y contratos PUB-A1/PUB-A4 sin incluir el shell administrativo.
  El código está integrado en la baseline pública y su Worker ya pasó el
  smoke exacto de staging en DEP-A3/PUB-A5.
- [x] Desplegar `publiex-admin-staging` y `publiex-web-staging` como Workers
  distintos; ejecutar sus smokes y conservar sus rollbacks de forma
  independiente. Producción y migración de datos permanecen separadas.
- [ ] Crear cuenta/recursos de producción únicamente tras aprobación.
- [ ] Recrear secretos; nunca copiarlos desde staging o Git.
- [ ] Migrar Turso y R2 a producción mediante scripts repetibles.
- [ ] Crear `publiex-admin-production` y `publiex-web-production` con
  configuración, bindings, telemetría e integración Git independientes.
- [ ] Configurar `admin.publiexmaracaibo.com` con Access deny-by-default y
  validar el administrativo antes de conectar el dominio público.
- [ ] Configurar `www.publiexmaracaibo.com` para la web pública sin Access,
  limitada a la API anónima allowlisted.
- [ ] Ejecutar smoke, seguridad, responsive, carga y restauración.
- [ ] Conservar Supabase/Vercel como rollback durante el período acordado.
- [ ] Retirar `/catalog` del bundle administrativo y `/admin` del repositorio
  público solo después del período de observación aprobado.
- [ ] Retirar producción anterior solo con aprobación final separada.

### Plan de despliegue separado

1. **DEP-A1 — contratos:** congelar las respuestas públicas allowlisted y las
   rutas privadas; el Worker público no compila ni enruta mutaciones
   administrativas.
2. **DEP-A2 — administrativo staging:** desplegar el panel con Access, Turso
   staging y datos ficticios; verificar autenticación, CRUD, responsive y
   rollback de versión/bindings.
3. **DEP-A3 — web staging:** desplegar desde `CatalogoPubliex` en otro Worker,
   consumir solo `GET /api/v1/catalog/*` y verificar catálogo, detalle, carrito,
   WhatsApp, moneda, banners e imágenes.
4. **DEP-A4 — R2 staging:** copiar un lote pequeño, verificar conteos, bytes y
   SHA-256 y completar la copia solo tras aprobación separada.
5. **DEP-A5 — producción temporal:** recrear en la cuenta empresarial dos
   Workers, secretos/bindings y pipelines; probar ambos en hostnames temporales
   sin cambiar DNS.
6. **DEP-A6 — administrativo:** conectar
   `admin.publiexmaracaibo.com`, confirmar Access y observar antes del cutover
   público.
7. **DEP-A7 — web pública:** ejecutar backup/import incremental, conectar
   `www.publiexmaracaibo.com` y conservar Vercel/Supabase como rollback.
8. **DEP-A8 — retiro:** después del período aprobado, retirar `/admin` legacy,
   `/catalog` transitorio y la plataforma anterior mediante aprobaciones
   destructivas separadas.

Gate:

- [ ] Conteos, integridad, bytes y checksums coinciden.
- [ ] Producción pertenece a la cuenta empresarial, no a la personal.
- [ ] Web pública y administrativo tienen Workers, dominios, pipelines y
  rollbacks independientes; Auth0 protege el login administrativo y Access
  solo queda como rollback durante el cutover.
- [ ] DNS/SSL y rollback fueron ensayados.
- [ ] Existen backups y restauración demostrada.

## Fase 8 — Hardening y entrega

- [x] F8-A1 — Añadir cabeceras JSON de seguridad y guard de origen para
  mutaciones API; pruebas focales y pipeline local aprobados. Evidencia en
  `docs/verification/2026-08-28-f8a1-request-security-local.md`.
- [x] F8-A2 — Probar degradación local accionable ante fallos de Turso/R2:
  respuestas `503 SERVICE_UNAVAILABLE` con `ApiErrorBody` y `request_id` sin
  SQL, tokens, claves R2 ni PII; Dashboard e Informes permiten reintentar y
  el editor de pedidos conserva el borrador sin falso éxito. Evidencia en
  `docs/verification/2026-09-02-f8-a2-degradation-local.md`.
- [x] F8-A3 — Accesibilidad operativa de primitives compartidos: `Modal` y
  `Drawer` gestionan foco inicial, `Tab`/`Shift+Tab`, `Escape` y restauración;
  `Select` mantiene las opciones del listbox fuera del orden de tabulación;
  `Input`, `Textarea` y `Select` asocian hints y errores mediante
  `aria-describedby`. La alta rápida de clientes y las regresiones de pagos,
  marketing y cotización pasan. Evidencia:
  `docs/verification/2026-09-02-f8-a3-accessibility-local.md`.
- [x] F8-A4 — Auditoría de controles visibles y cierre seguro: los controles
  revisados de shell, módulos comerciales, Página web, Informes y Configuración
  tienen navegación, estado, descarga, reintento o mutación real; los estados
  sin proveedor se explican sin prometer ejecución. `Escape` no cierra alta de
  cliente, pago, cierre de cotización ni aviso de pedido mientras guardan.
  Evidencia:
  `docs/verification/2026-09-02-f8-a4-visible-controls-local.md`.
- [x] F8-A9 — Auditoría local de autenticación, autorización, origen,
  validación, uploads, allowlists, secretos/PII y dependencias verificada el
  2026-09-04. `pnpm check`, `scan:bundle` y la auditoría de dependencias
  pasaron; se dejó identificado el aviso moderado de `fflate@0.8.2` y se
  separaron los gates que solo pueden demostrarse en Cloudflare staging
  (rate limiting, cookies/HSTS, alertas y rotación). Evidencia:
  `docs/verification/2026-09-04-f8-a9-security-audit-local.md`.
- [x] F8-A9b — `fflate` actualizado de `0.8.2` a `0.8.3` para corregir el
  aviso moderado de ZIP64 malformado. `pnpm audit --prod` ya no reporta
  vulnerabilidades y `pnpm check` conserva las 785 pruebas y el build. No se
  actualizaron otras dependencias. Evidencia:
  `docs/verification/2026-09-04-f8-a9-fflate-patch.md`.
- [x] F8-A10 — Hardening de supply chain y CI: actions fijados por SHA y
  `contents: read` en ambos workflows; el repositorio público incorporó CI;
  `nanoid`, `browserslist`, `postcss` y `esbuild` quedaron en versiones
  corregidas. Los pipelines y auditorías de dependencias de ambos repositorios
  pasan. Rate limiting, HSTS, permisos remotos de Turso/R2, alertas y rotación
  siguen siendo gates externos. Evidencia:
  `docs/verification/2026-09-08-f8-a10-security-hardening.md`.
- [x] La decisión de autenticación del 2026-09-08 cambió el login normal del
  administrativo a Auth0 Free con Universal Login y un BFF del Worker. El corte
  local usa Authorization Code + PKCE, cookie opaca y `auth_sessions` en Turso,
  sin roles ni alta de empleados todavía. Evidencia en
  `docs/verification/2026-09-08-auth0-login-foundation-local.md` y decisión
  `docs/decisions/0020-auth0-bff-login.md`.
- [x] La entrada local del administrativo redirige directamente a `/auth/login`
  cuando no hay sesión; la pantalla propia queda reservada para errores de
  callback y el retorno explícito de logout. El proxy de desarrollo reenvía
  `/auth/*` al Worker para conservar el mismo origen. Evidencia:
  `docs/verification/2026-09-09-auth0-direct-login-local.md`.
- [x] Staging publicó el commit `8b42ac6` en la versión Worker
  `e25fdcbd-18a2-4685-8f92-eac3563b9075` después de enrutar `/auth/*` con
  `run_worker_first`, corrigiendo el acceso del BFF Auth0. El smoke remoto llegó
  al Universal Login con correo, contraseña y recuperación visibles. No se
  modificaron datos ni producción. Evidencia:
  `docs/verification/2026-09-09-auth0-worker-routing-staging.md`.
- [x] La fundación anterior de Access/RBAC (`0032`, `admin_users` y
  `INTERNAL_AUTH_ENABLED`) queda conservada como evidencia/rollback, pero está
  supersedida por Auth0 y no se combina con su sesión.
- [x] Sesión de Cloudflare Access ajustada a una semana para la aplicación
  `Publiex Admin`; se conserva únicamente como rollback mientras se cierran los
  gates de Auth0. No se cambiaron proveedor, allowlist, WARP, MFA, DNS, Workers
  ni secretos. Evidencia: `docs/verification/2026-09-08-cloudflare-access-session.md`.
- [x] Gate restante de staging Auth0: cerrado por confirmación explícita del
  dueño el 2026-09-10. La configuración básica, el owner y el smoke del
  Universal Login tienen evidencia en
  `docs/verification/2026-09-09-auth0-worker-routing-staging.md`; el smoke de
  login/logout, el rechazo de `state` manipulado y el rollback remoto con
  `AUTH0_ENABLED` constan en
  `docs/verification/2026-09-09-auth0-staging-gate.md`. Los controles de
  hardening y producción permanecen en sus gates separados.
- [ ] Completar en staging/producción la auditoría operativa de autenticación,
  autorización, rate limiting, secretos y PII.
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
| Shell y acceso | AUTH-01 a AUTH-03, navegación, moneda, búsqueda global, cerrar sesión | Parcial: la fundación local Auth0 BFF cubre PKCE, callback, cookie opaca, sesión privada sin roles y logout; staging continúa bajo Access hasta completar el gate Auth0; búsqueda agrupada y selección profunda de Producto, Pedido, Cotización y Cliente pasaron smoke autenticado remoto | Sesión Auth0 validada por Worker en staging, bloqueo real, cierre/revocación y búsqueda agrupada funcional |
| Inicio | DASH-01, alertas, ventas, cobros, pedidos, actividad y accesos rápidos | GET `/api/v1/dashboard` protegido, métricas y listas agregadas desde Turso; UI sin fixtures con estados de carga/error/vacío y moneda USD/VES; eje semanal `1/7/14/21/28` más último día verificado localmente; F6-A3 compara métricas, serie diaria, pendientes, alertas, actividad y oportunidades con un fixture amplio y controles SQL independientes; smoke autenticado de métricas, acciones de navegación, moneda y viewport móvil comprobado en staging; las acciones que escriben datos y smokes de volumen remoto siguen pendientes | Métricas consultadas en Turso, alertas explicables y acciones con destino real |
| Clientes | CUS-01 a CUS-09: lista, alta rápida, ficha, resumen, pedidos, cotizaciones, pagos, datos y notas | CRUD, búsqueda, archivo, contacto y recarga verificados en staging; CUS-A1 conecta métricas, CUS-A2 filtros avanzados y CUS-A3 insights de ficha desde `orders`/`order_items` localmente; ficha comercial mantiene consultas y estados responsive; smoke autenticado de la ficha comercial verificado con fixture sintético y limpieza posterior | CRUD/archivo/búsqueda persistidos, cálculos server-side y todos los tabs operativos |
| Categorías | CAT-01: listar, crear, editar, ordenar/desactivar | CRUD protegido, slug derivado, edición, desactivación y UI responsive verificados en staging | CRUD Turso operativo, protección de relaciones, orden persistido y consumo compartido por catálogo público |
| Productos | PRO-01 a PRO-06: lista, alta, edición, detalle, imágenes, variantes, ofertas y publicación | CRUD, activo/web, keywords, variantes, ofertas y conflicto verificados en staging; el smoke remoto verificó portada privada en tarjetas, fallback, selector multipart real, modal propio y limpieza de fixture. El lote/migración de catálogo y banner ya están verificados con datos reales en staging; el adaptador µm del Worker público, el CRUD de banners y la publicación pública siguen pendientes | CRUD Turso completo, activo y web independientes, `Gratis`, disponibilidad, preview y responsive |
| Imágenes | PRO-03: subir, estado, alt, reordenar, portada y eliminar | Parcial operativo: metadatos Turso, carga multipart mediada, checksum, store R2 privado, preview autenticado, selector real, fallback, modal, compensación/idempotencia ante restricción real y reconciliación programada por scope están verificados en staging; el lote masivo ya está copiado y verificado, mientras una caída real de red/servicio, el adaptador público y el smoke visual con datos reales permanecen pendientes | Binarios R2, metadatos Turso, checksum, confirmación y recuperación de errores |
| Cotizaciones | QUO-01 a QUO-04 y DOC-01: lista, alta/edición, detalle, revisión, conversión y presupuesto | Staging: snapshot, alta/edición, detalle, recarga, cierre, reapertura, conflicto y conversión verificados; F5-G1 añade localmente conversión idempotente, recarga y comprobación de snapshots tras cambiar catálogo; F5-G2 verifica preview, acciones y etiquetas de tabla en escritorio/móvil; preview, descarga PDF bajo demanda y compartir manual por WhatsApp desde snapshot comprobados localmente; F5-B2f-PDF-on-demand elimina la persistencia de PDFs nuevos y conserva las rutas históricas solo para transición; F5-B2h añade selección local/privada de referencias visuales; F5-B2i usa compartir nativo o descarga + `wa.me` sin API ni persistencia | Snapshot persistido, edición, cierre/conversión idempotente, imagen elegible, PDF real y entrega manual facilitada |
| Pedidos | ORD-01 a ORD-09: lista, alta/edición, detalle, producción, entrega, pago y recibo | Staging: alta, edición, detalle, recarga, conflicto, corte, Hecho, Entregado y origen de cotización verificados; F5-G1 comprueba localmente la traza cotización→pedido→pago parcial/final→Hecho→Entregado, la limpieza de `cut_requested`, la recarga y el recibo desde snapshot; F5-G2 recorre el flujo visible en móvil y comprueba estados offline/reintento, foco, cards y ausencia de overflow; el smoke F5-B2c/e creó el pedido sintético `00001`, registró pago USD, dejó saldo `$0.00` y abrió el recibo; F5-B2f-PDF-on-demand genera el recibo bajo demanda desde snapshot y deja `document_files` como compatibilidad histórica; F5-B2i facilita manualmente el recibo por WhatsApp; ORD-R1 añade confirmación local previa a `Hecho`, con `Enviar ahora` bloqueado hasta autorizar y configurar delivery | Persistencia, estados válidos, `cut_requested` incompatible con Hecho/Entregado y trazabilidad |
| Pagos | PAY-01 a PAY-03: lista, registro global y detalle | Staging: fixture sintético `00001` registró pago USD completo, saldo `$0.00`, listado global y filtro USD; F5-G1 verifica localmente pagos parcial/final idempotentes, saldo exacto y persistencia sin PDF; F5-G2 comprueba el modal de pago y su transición visible en móvil; recibo abrió preview y descarga bajo demanda sin persistencia. BsF, escritura con datos reales y borrado siguen fuera de alcance | Pagos multimoneda persistidos, listado global, tasa histórica, saldo exacto, idempotencia y recibo |
| Marketing | MKT-01 a MKT-06: centro, segmentos, campañas, edición, resultados y plantillas | UI autenticada de audiencia, segmentos, formularios de campaña/plantilla y estados vacíos comprobada en staging; local: borradores reales con alta/edición, todos/manual/segmento, filtros combinables, conteo, snapshots server-side MKT-A2/MKT-A3, outbox MKT-A4b, consentimiento/preparación MKT-A4c, plantillas reutilizables MKT-A5 con CRUD/archivo/activación, resumen MKT-A6 y despacho Gmail MKT-A4d con activación/pausa, presupuesto, reintentos y estado desconocido. Secrets de staging configurados y smoke controlado de un mensaje aceptado; `EMAIL_DELIVERY_ENABLED` quedó apagado después de la prueba. No hay atribución | Campañas persistidas, destinatarios confirmados, estados reales, envío controlado y atribución explicada |
| Página web | WEB-01 a WEB-05: resumen, tasa, analítica, publicación y banners | Las cinco secciones, estados vacíos, formulario de Banner sin guardar y viewport móvil cargan autenticados en staging; WEB-A3 añade eventos comerciales confirmados de carrito/WhatsApp y WEB-A4 conecta en staging la fuente técnica de Cloudflare Web Analytics, con rangos Hoy/3/7/30/Mes actual/Personalizado, series diarias separadas, ejes y fallback sin inventar tráfico. El smoke remoto del 2026-09-08 confirmó 2 visitas y 2 vistas de página, además de `200` en las rutas privadas de Página web; evidencia en `docs/verification/2026-09-08-web-a4-staging-smoke.md`. El catálogo migrado y el banner ya responden por la API pública; Resumen/Publicación muestran `Sin conexión` mientras la publicación real no está conectada. Atribución, publicación pública, CRUD de banners desde el panel y smoke visual con datos reales siguen pendientes | Tasa manual con historial, publicación controlada, errores, Web Analytics conectada, atribución confirmada, CRUD de banners y carga R2 |
| Informes | REP-01 a REP-06: ventas, productos, clientes, pagos, preview y exportación | Las cuatro categorías, filtros, previews y controles de exportación cargan autenticados en staging con el fixture sintético, y el viewport móvil no tiene overflow; F6-B2 añade control SQL independiente con un fixture amplio y confirma paridad de filas entre preview, CSV y XLSX; CSV/XLSX/PDF se activaron en cada categoría. La consistencia con datos reales de negocio a mayor escala y la carga siguen pendientes | Consultas verificables, filtros, PDF generado, XLSX/CSV consistentes y smoke autenticado |
| Configuración | SET-01 a SET-09: empresa, documentos, recordatorios, pagos, integraciones, acceso, backups, exportes y preferencias | Todas las secciones de Configuración cargan autenticadas en staging, con valores actuales, identidad Access y viewport móvil sin overflow; SET-A2/A3/A4 ya tienen smoke remoto de escritura con persistencia y recarga comprobadas para las seis rutas privadas, además de validación, conflictos, auditoría y UI responsive; R2, integraciones y backups reales siguen pendientes | Persistencia completa por sección, seguridad y confirmaciones; sin LAN, pairing, SQLite, sync local ni moneda principal |
| Diagnóstico | SYS-01 y SYS-02: sin conexión, errores y reintentos | Local: indicador reacciona a `online/offline`, contrato de errores uniforme, evento técnico allowlisted y guardia común que bloquea mutaciones sin red; F8-A2 añade 503 sanitizados ante fallos inyectados de Turso/R2, reintento explícito en Dashboard/Informes y conservación de borradores; F8-A3 cubre foco, teclado y asociaciones de campo en primitives y alta rápida de clientes; F8-A4 evita cierres por Escape durante mutaciones y hace explícitos los límites de backup/delivery; F8-A5 prueba en matriz origen, validación estricta, idempotencia, revisión optimista, auditoría y rollback ante fallo de persistencia; F8-A6 extiende la matriz a lecturas privadas, queries desconocidas y allowlists de respuesta; F8-A7 evita almacenamiento compartido de JSON privados y mantiene binarios históricos solo en caché privada; el reintento sigue dependiendo de la clave generada por cada operación | Escrituras bloqueadas sin Internet, errores accionables y reintento idempotente |
| Catálogo público coordinado | PUB-01 a PUB-05: inicio, búsqueda/categoría, producto, carrito y estados | Parcial operativo: PUB-A1/PUB-A4 y la UI pública fueron extraídos a `Alegark/CatalogoPubliex`; el SHA `8cf75cec` pasó pipeline, smoke HTTP allowlisted y el Worker sirve la política de media R2 privada. El lote/import del inventario ya está verificado en staging y las rutas públicas devuelven categorías, productos, banner, tasa e imagen; falta adaptar el lector público a micrómetros, repetir el smoke visual con datos reales, completar backup integral y ejecutar el cutover | Aplicación pública separada en `www.publiexmaracaibo.com`, sin Access ni shell administrativo; lee Turso/R2 mediante API allowlisted y conserva la web actual hasta cutover aprobado |

Reglas de cierre transversal:

- [x] Cada control visible del administrativo auditado ejecuta una acción real,
  navega, descarga, reintenta o queda explicado/deshabilitado hasta estar listo;
  los gates de publicación pública, backups, analítica y delivery permanecen
  fuera de alcance hasta su configuración aprobada.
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

1. **F3-A, clientes:** CRUD, búsqueda, archivo, recarga, contacto y ficha
   comercial están verificados en staging con fixtures sintéticos; CUS-A1/A2/A3
   y la selección profunda de Cliente desde búsqueda global también pasaron
   smoke autenticado de lectura usando el fixture de Gmail, sin nuevas
   mutaciones. Las escrituras, notas y WhatsApp conservan sus evidencias y
   smokes específicos.
2. **Cierre residual F2:** el contrato uniforme de errores, la observabilidad
   allowlisted, los Workers Logs nativos de staging al 100 % y el bloqueo local
   de mutaciones sin red quedaron cerrados. Falta documentar la retención
   efectiva y decidir consulta avanzada, exportación o alertas por entorno; no se
   implementará una cola local y el reintento continúa siendo explícito.
3. **F3-B, catálogo:** F3-B.1 está verificado localmente y F3-B.2 Productos
   cerró su smoke autenticado en staging. PRO-03 muestra una portada mediante
   R2 privado en la tarjeta remota, con fallback, selector multipart real y
   diálogo propio de eliminación comprobados; la reconciliación programada
   conserva los tombstones y filtra por scope. F4-A2c añade la carga/preview
   privada de la primera imagen de cada banner en local. El lote real,
   migración y publicación pública permanecen pendientes.
4. **F4, archivos:** F4-A1b y el subcorte local F4-A2a dejaron listo el gestor
   de metadatos y la política de carga mediada con store inyectable, checksum e
   idempotencia. F4-A2b y el smoke remoto de producto tienen adaptador R2,
   preview privado, fallback, modal, selector multipart real y limpieza
   sintética verificados en staging; F4-A2c completa localmente la primera
   carga/preview de banners, F4-A2d prueba la compensación/idempotencia con
   fallos controlados y F4-A2e cubre reemplazo/retirada coordinados con
   limpieza posterior al commit. El reconciliador programado se verificó con
   cron real, lote acotado y aislamiento por scope. La contención local de un
   transporte Turso no disponible está cubierta por pruebas; una caída real,
   si se exige, además del lote/migración y la política pública, permanece fuera
   del gate ejecutado.
5. **F5, operación comercial:** Cotizaciones, Pedidos y su conversión están
   verificados en staging; pagos y recibos están cerrados localmente en F5-B2a/e.
   F5-G1 añade una prueba local de trazabilidad completa con recarga, conversión
   y pagos idempotentes, estados `Hecho`/`Entregado`, snapshots inmutables ante
   cambios de catálogo y recibo sin PDF persistido. F5-G2 suma el gate local
   responsive de escritorio/móvil, estados offline con reintento, foco y
   ausencia de overflow para el flujo comercial; la repetición con datos reales
   y el smoke remoto de este flujo siguen pendientes.
   F5-B2f-PDF y F5-B2f-PDF-on-demand generan el PDF desde el snapshot sin
   persistir binarios nuevos; el código integrado bloquea el POST histórico con
   `410 DOCUMENT_PERSISTENCE_DISABLED` y conserva `0027`/GET/contenido/DELETE
   únicamente para artefactos antiguos. El Worker de staging ya fue promovido
   al commit `431ba718e4dacee3a87c80fc275bafe87a504e45` (versión Wrangler
   `be2c24d9-be05-43f0-8066-bc8fe9a05691`) sin aplicar migraciones. El smoke
   autenticado de cotización comprobó preview, descarga bajo demanda, ausencia
   de controles de persistencia y ausencia de overflow en viewport móvil. El
   smoke autenticado de recibo comprobó el flujo con el fixture sintético `00001`,
   pago USD completo, saldo en cero, listado global y preview/descarga bajo
   demanda; el pedido quedó `Entregado` y se documenta que no hay endpoint de
   borrado de pagos/pedidos. F5-B2h permite elegir
   referencias de productos o un archivo autorizado temporal para una segunda
   página del presupuesto, sin persistir media. F5-B2i facilita compartir
   manualmente presupuesto/recibo por WhatsApp desde el preview, con PDF
   temporal y fallback de descarga + chat prellenado; no integra API ni envía
   automáticamente. La selección persistente de portada R2 y su reconciliación
   permanecen separadas.
6. **F6, explotación:** F6-A Dashboard, F6-B Informes y F6-C exportación local
   quedaron cerrados con contrato, consultas y UI sin fixtures. F6-B2 añadió
   un fixture amplio de varios meses y controles SQL independientes para las
   cuatro categorías, además de paridad de filas entre preview, CSV y XLSX. El
   Dashboard pasó smoke autenticado de métricas, actividad, moneda,
   navegación y móvil; los cuatro previews y controles de Informes también
   pasaron smoke con el fixture sintético, incluyendo CSV, XLSX y PDF bajo
   demanda en cada categoría.
   F6-A1 ya comprobó localmente los destinos de las acciones rápidas y el
   montaje/cancelación de altas. F6-A2 recorre localmente el alta de cliente
   desde el contrato HTTP del Worker hasta SQLite efímera, comprueba el reintento
   idempotente, la recarga y el agregado de clientes inactivos del Dashboard.
   F6-A3 valida localmente el Dashboard con pedidos, pagos, cotizaciones,
   actividades y clientes de varios meses; el smoke remoto de mutaciones y
   volumen sigue pendiente.
   ORD-R1 añadió localmente la
   confirmación previa al estado `Hecho`, sin activar delivery; el proveedor,
   publicación, analítica y escrituras permanecen pendientes. Marketing y
   Página web tienen smoke de lectura.
7. **SET-A2, empresa y documentos:** contrato, migración `0019`, repositorios,
   endpoints privados, cliente y UI responsive quedaron verificados en local.
   La pantalla completa cargó en staging y el smoke autenticado de escritura
   confirmó `200` para empresa y documentos, persistencia tras recarga y
   restauración de la preferencia sintética. No se aplicaron migraciones
   remotas; R2 y la validación de conflictos de producción siguen pendientes.
8. **SET-A3, recordatorios y métodos de pago:** contrato, migración `0020`,
   repositorios, endpoints privados, cliente y UI responsive quedaron verificados
   en local. Los umbrales no envían mensajes; las cuentas son referencias
   visibles sin secretos y se desactivan en lugar de eliminarse. El smoke
   autenticado confirmó `200` para recordatorios y métodos de pago; producción,
   integraciones, acceso y backups/exportes reales siguen pendientes.
9. **SET-A4, acceso y exportes:** contrato, migración `0021`, repositorio,
   endpoint privado, cliente y UI responsive quedaron verificados en local. La
   preferencia de carpeta no accede al sistema de archivos y el cierre de
   sesión delega en Cloudflare Access. El smoke autenticado confirmó `200` para
   exportes y la ruta legacy de preferencias, con persistencia y limpieza de un
   valor sintético; las integraciones de infraestructura siguen pendientes.
   Evidencia conjunta de SET-A2/A3/A4:
   `docs/verification/2026-09-02-settings-write-staging-smoke.md`.
10. **WEB-A1/WEB-A2a/WEB-A3/WEB-A4/F4-A2c/F4-A2e, control privado, analítica y banners de Página web:** contrato,
    migraciones `0022`/`0025`, repositorios, rutas privadas, cliente y UI
    responsive quedaron verificados en local. La tasa manual conserva historial
    y auditoría; la preferencia de publicación automática solo se persiste y no
    ejecuta un job. Banners permite CRUD, activación, borrado lógico, orden de
    metadatos, carga/preview privado de su primera imagen y reemplazo/retirada
    coordinados con limpieza posterior al commit mediante R2 en local.
    WEB-A3 ya deja eventos comerciales propios y agregaciones locales en Turso,
    y WEB-A4 conecta el adaptador server-side con Web Analytics en staging; el
    smoke autenticado confirmó el esquema RUM y la serie técnica diaria. La
    atribución de cotización/compra, publicación real, reconciliación remota,
    migración pública y producción siguen pendientes. Evidencia base:
    `docs/verification/2026-09-04-web-a3-analytics-local.md`, revisión visual
    `docs/verification/2026-09-04-web-a3-chart-local.md` y gate remoto
    `docs/verification/2026-09-08-web-a4-staging-smoke.md`.
11. **Shell-A2, selección profunda:** cada resultado disponible de búsqueda
    global abre el registro solicitado mediante su identificador estable. El
    smoke autenticado de Producto, Pedido y Cotización pasó en staging, junto
    con el estado sin resultados y el viewport móvil sin overflow; Clientes
    permanece pendiente por ausencia de registros autorizados. La prueba focal
    y el pipeline local quedaron en verde (490 pruebas). Evidencia:
    `docs/verification/2026-09-02-shell-search-staging-smoke.md`.
12. **MKT-A2, vista previa de audiencia:** el Worker calcula clientes con correo
    válido y filtros combinables de inactividad, gasto mínimo y pedidos mínimos;
    la UI muestra estados de carga/error/vacío y diseño responsive. La consulta
    continúa siendo de solo lectura y no envía correos; su filtro puede pasarse
    al editor de campañas.
13. **Marketing email, MKT-A3/MKT-A4b/MKT-A4c/MKT-A4d:** una campaña puede
    guardar `all`, `segment` o `manual`; el Worker normaliza el filtro, congela
    destinatarios válidos en `campaign_recipients`, expone consentimiento
    privado y prepara el outbox solo para consentimiento `subscribed`. Los
    eventos se retienen 90 días, los fallos tienen reintentos acotados y el
    adaptador Gmail usa OAuth con recuperación de filas atascadas y resultado
    `unknown_outcome`. Secrets de staging y smoke autenticado de un mensaje
    quedaron verificados; la corrección de contexto `fetch` del Worker se
    desplegó y `EMAIL_DELIVERY_ENABLED` volvió a `false`. Métricas de
    apertura/respuesta/compra, rebotes, producción y cutover siguen pendientes.
14. **MKT-A5, plantillas reutilizables:** el centro de Marketing lista y permite
    crear, editar, activar/desactivar y archivar plantillas privadas. El editor
    conserva asunto y cuerpo con saltos de línea, y `Usar en campaña` solo
    precarga un borrador; no interpola variables, no envía y no expone secretos.
    Las mutaciones son idempotentes, auditables y protegidas por revisión
    optimista. El pipeline local quedó en verde con 580 pruebas; proveedor,
    staging y producción siguen fuera de alcance.
15. **MKT-A6, resultados del outbox:** el Worker expone un resumen privado por
    campaña con conteos consistentes de destinatarios y eventos de entrega
    locales; Marketing lo muestra en un modal responsive con reintento y última
    actividad. No representa métricas de apertura, respuesta o compra atribuida,
    y no activa proveedor ni envío externo. El pipeline local quedó en verde con
    585 pruebas.
16. **PUB-A1, lectura pública controlada del catálogo:** el Worker expone sin
    Access las rutas de categorías, productos paginados, detalle por `slug` y
    tasa vigente. Solo devuelve categorías activas, productos activos y visibles
    en web, variantes/ofertas/medios activos y una respuesta allowlisted sin
    revisiones, claves internas, keywords ni credenciales. La consulta valida
    parámetros, limita página/colecciones y mantiene URLs de imágenes en `null`
    hasta integrar R2. El corte está verificado localmente con 593 pruebas; no
    conecta la web pública ni cambia staging/producción.

17. **Auditoría de brechas 2026-08-28:** se consolidó qué áreas están
    comprobadas localmente, cuáles siguen parciales y qué pendientes requieren
    R2, proveedor de correo, migración/cutover o smoke en staging. Evidencia:
    `docs/verification/2026-08-28-roadmap-gap-audit.md`.
18. **F8-A1, hardening HTTP local:** las respuestas JSON incorporan cabeceras
    mínimas de seguridad y las mutaciones `/api/` rechazan un `Origin` externo
    antes de Access mediante `APP_ORIGIN` opcional. El corte quedó verificado
  localmente con 600 pruebas. No sustituye rate limiting operativo, Access,
  staging ni una revisión de despliegue. Evidencia:
  `docs/verification/2026-08-28-f8a1-request-security-local.md`.
19. **PUB-A2, UI pública local:** `/catalog` consume los contratos públicos sin
    Access y presenta búsqueda, categorías, cuadrícula, detalle por `slug`,
    variantes, descuentos, carrito persistente, conversión USD/BsF y consulta
    por WhatsApp. Los estados de carga, vacío, error, desconexión y producto
    inexistente tienen acciones claras y el layout responde en escritorio,
    tablet y móvil. Las imágenes permanecen en placeholder hasta R2; no hay
    checkout, pago, despliegue ni cutover. El pipeline integrado queda en 609
    pruebas. Evidencia:
    `docs/verification/2026-08-28-pub-a2-catalog-ui-local.md`.
20. **PUB-A3, paridad visual pública local:** se alinearon la cabecera, el
    carrusel de promoción, la barra de búsqueda/categorías, la cuadrícula, la
    galería de detalle, el carrito flotante, el aviso de cookies y el pie de
    página con la referencia `CatalogoPubliex`. Se añadieron controles de
    teclado/táctiles, movimiento reducido y un gate móvil de 393 px sin overflow.
    El carrusel usa fallback de marca o portadas entregadas por el contrato;
    banners administrables, media R2, despliegue y cutover siguen fuera de
    alcance. Evidencia:
    `docs/verification/2026-08-29-pub-a3-catalog-public-parity-local.md`.
21. **PUB-A4, banners públicos desde metadatos locales:** se añadió
    `GET /api/v1/catalog/banners` con allowlist, enlaces seguros y filtros que
    impiden publicar banners enlazados a productos ocultos o categorías inactivas.
    `/catalog` usa los banners como carrusel y conserva el fallback cuando el
    endpoint no está disponible. R2, URLs firmadas, despliegue y cutover siguen
    fuera de alcance. Evidencia:
    `docs/verification/2026-08-30-pub-a4-public-banners-local.md`.

22. **CUS-A3, insights calculados de la ficha:** el Worker expone una ruta
    privada allowlisted que suma unidades, devuelve hasta cinco productos
    frecuentes desde snapshots de `order_items` y selecciona la nota importante
    activa más reciente. La pestaña `Resumen` consume el contrato con estados
    de carga/error/reintento y layout responsive, sin migración ni escritura.
    El corte quedó verificado localmente; staging, producción y smoke visual
    autenticado siguen pendientes. Evidencia:
    `docs/verification/2026-08-30-cus-a3-customer-insights-local.md`.

No marcar campañas, informes ni migración masiva como operativos mientras no
existan persistencia, verificación extremo a extremo y los gates de su fase.
La UI puede diseñarse en paralelo contra contratos cerrados, pero no sustituye
la verificación del flujo completo.

## Plantilla de tareas delegadas

- **Equipo:** una sola identidad Luna `max` por corte realiza implementación,
  revisión, correcciones y revalidación; no crear un segundo revisor,
  implementadores nuevos ni agentes auxiliares, y no ejecutar trabajo paralelo
  sobre los mismos archivos.
- **Modelos:** Luna `max` es la única identidad de implementación y revisión;
  Sol `medium` solo prepara o corrige documentación cuando el dueño lo pide.
  No usar OMP, Ox, DeepSeek ni agentes auxiliares en cortes nuevos.
- **Secuencia:** implementar → verificar → revisar por navegador/código →
  corregir con el mismo implementador → comprobar → documentar.
- **Objetivo:** resultado único y observable.
- **Contexto:** secciones exactas de `SPECS.md`, `docs/STYLE.md` y archivos relevantes.
- **Dependencias:** gates previos y aprobación aplicable.
- **Archivos/servicios permitidos:** alcance explícito.
- **Acceptance criteria:** checklist verificable.
- **Verification:** pruebas automáticas y manuales.
- **Rollback:** cómo regresar sin perder datos.
- **Fuera de alcance:** decisiones no delegables.
- **Entrega:** diff, resultados, riesgos y evidencia.

## Corte STG-A1 ejecutado y preflight

### STG-A1 — Promoción controlada del estado local a Cloudflare staging (cerrado)

**Modelo de ejecución:** Luna `max` implementa, verifica, revisa y corrige el
mismo corte. Sol no participa en código, pruebas ni despliegue; su trabajo de
planificación termina con esta actualización documental.

**Objetivo:** preparar un release candidate reproducible del estado local,
crear un staging v2 limpio y reversible, promover el Worker solo tras validarlo
y comprobarlo sin modificar producción, la web pública vigente, Supabase ni
Storage de rollback.

**Preflight local autorizado para Luna `max`:**

1. Leer únicamente `AGENTS.md`, esta sección, las secciones de entornos y
   migración de `SPECS.md`, y las evidencias citadas por PUB-A2/F8-A1.
2. Inventariar el diff y confirmar que todos los archivos pertenecen a cortes
   documentados; no descartar ni reescribir cambios del dueño.
3. [x] Endurecer el runner para comparar los checksums existentes antes de
   aplicar cualquier migración y preparar un comando cuyo modo predeterminado
   sea solo plan (`apps/api-worker/scripts/migrate-staging.ts`).
4. Ejecutar `pnpm check`, `git diff --check` y escaneo de secretos; registrar
   conteos reales sin copiar credenciales o datos sensibles.
5. Preparar un manifiesto de release con commit objetivo, migraciones por
   aplicar, variables/bindings requeridos, smoke y rollback. No hacer commit,
   push, migración remota o deploy durante este preflight.

**Gate remoto — requiere aprobación nueva del dueño:**

1. [x] Conservar `publiex-admin-staging` sin escrituras y crear
   `publiex-admin-staging-v2` como base `libsql` independiente. Creada el
   2026-08-29 en `aws-us-east-1`, grupo `default`; la base anterior permanece
   intacta.
2. [x] Generar una credencial exclusiva para v2 y ejecutar primero el plan de
   migración; el plan devolvió las 26 migraciones pendientes sin escrituras.
   La credencial permanece solo local.
3. [x] Aplicar `0001`–`0026` a v2 y verificar esquema/FKs/índices y checksums.
   La base se creó sin datos reales; el smoke R2 posterior dejó únicamente
   fixtures sintéticos inactivos y una imagen de prueba, documentados en
   `docs/verification/2026-08-30-f4a2-r2-live-smoke.md` y en la auditoría del
   2026-08-31.
4. [x] Hacer commit/push del release candidate aprobado (`4da996e` en
   `codex/f3a-clientes-core`).
5. [x] Cambiar secretos de staging y desplegar Worker + Static Assets mediante
   Wrangler, conservando los valores anteriores para rollback.
6. [x] Ejecutar smoke autenticado del panel y smoke controlado de `/catalog`
   en la sesión de staging; la navegación de módulos y los estados vacíos
   cargaron sin errores de consola. Evidencia:
   `docs/verification/2026-08-29-stg-a1-authenticated-smoke.md`.
   La persistencia, R2 y una revisión visual manual por viewport quedan para
   sus cortes específicos. El smoke R2 posterior usó solo datos ficticios y no
   representa una carga de negocio real.
7. Corregir con la misma Luna `max`, repetir el pipeline y redeplegar solo si el
   primer smoke encuentra fallos.
8. Actualizar `ROADMAP.md` y una evidencia fechada diferenciando local, staging
   y pendientes de producción.

**Criterios de aceptación:**

- El commit desplegado, versión del Worker y migraciones remotas quedan
  identificados sin exponer secretos.
- `publiex-admin-staging-v2` registra `0001`–`0026` con sus checksums locales,
  sin pendientes ni errores de integridad; la base anterior continúa disponible
  como rollback.
- Los 626 tests actuales o un total superior pasan junto con lint, formato,
  typecheck, build, Wrangler dry-run y escaneo del bundle.
- Access sigue protegiendo el panel de staging; no se relaja producción.
- Clientes, Productos, Cotizaciones, Pedidos, Pagos, Marketing, Página web,
  Informes y Configuración cargan sin errores de esquema.
- `/catalog` consume PUB-A1/PUB-A2/PUB-A3/PUB-A4 y conserva placeholders mientras
  R2 no esté integrado; este corte no publica todavía la web definitiva.
- Existe rollback probado o ejecutable para Worker y Turso staging.

**Fuera de alcance:** crear R2, copiar Storage, activar proveedor de correo,
enviar campañas, cambiar DNS/dominio, desplegar producción, retirar Supabase o
hacer cutover público. Esos trabajos conservan cortes y aprobaciones separados.

**Corte posterior a STG-A1 (histórico):** F4-A2/R2 staging se ejecutó con
bucket/binding, adaptador real, lote aislado, SHA-256, reconciliación y rollback.
El residuo operativo y los gates siguientes están descritos en
`Siguiente gate propuesto` y en la sección F4-A2 ejecutada.

**Preflight local de STG-A1 (2026-08-29):** rama `codex/f3a-clientes-core`,
`HEAD` `a5882aa`, 232 archivos modificados/no versionados (230 cambios
acumulados y dos documentos de evidencia), migraciones `0001` a `0026` presentes
y `apps/api-worker/wrangler.jsonc` identificado como la configuración activa.
El pipeline local pasa con 612 pruebas (60 api-contract, 10 domain, 17 ui,
289 admin-ui y 236 api-worker); el manifiesto de release quedó
preparado y la decisión blue/green está cerrada. STG-A1a de seguridad del runner
quedó verificado localmente; v2 fue creada, migrada y verificada sin datos de
negocio. El commit `4da996e` fue publicado y el Worker se desplegó con la
versión `74d9b113-5b66-4d55-a26e-c4e270809a93`. El smoke autenticado visual y de
`/catalog` pasó el 2026-08-29 con sesión de navegador, sin escrituras y sin
errores de consola; el smoke HTTP anónimo confirmó Access 302 en `/`,
`/api/health` y `/api/session`. Evidencia:
`docs/verification/2026-08-28-stg-a1-preflight-local.md` y
`docs/verification/2026-08-29-stg-a1-authenticated-smoke.md`, además del
manifiesto y la decisión en
`docs/decisions/0010-staging-migration-0011-drift.md`. La revalidación remota de
solo lectura del 2026-08-29 no encontró cambios; no se ejecutaron escrituras,
migraciones, deploys ni operaciones de R2.

## Corte reciente y siguiente trabajo

### WEB-A4 — Fuente técnica de tráfico de Cloudflare Web Analytics

**Estado:** corte local y gate remoto cerrados el 2026-09-08 (UTC). El contrato,
adaptador server-side, fallback, UI, tests y revisión responsive quedaron
revalidados; el Worker `publiex-admin` obtiene ahora visitas y vistas de página
confirmadas desde la propiedad `publiex-web-staging.publiex.workers.dev`.
El smoke autenticado observó 2 visitas y 2 vistas de página en siete días. La
migración aditiva `0029_analytics_events` quedó aplicada en staging v2 y no hay
migraciones pendientes. La corrección del reloj determinista del registro
público permanece en el corte local previo.

**Objetivo:** alimentar el panel con visitas y vistas de página confirmadas,
sin confundirlas con los eventos comerciales de Turso. El rango seguirá siendo
el seleccionado por el usuario y el gráfico conservará el día en el eje
horizontal y la cantidad en el eje vertical.

**Alcance ejecutado del corte autorizado:**

1. [x] Congelar en staging el identificador de la propiedad Web Analytics y el
   alcance permitido (visitas, vistas, rutas y, si procede, Web Vitals), sin
   almacenar PII innecesaria.
2. [x] Implementar el adaptador server-side con respuestas
   `ok`/`not_configured`/`unavailable`, rango 1–31 días y timeout de 4 s; las
   credenciales solo se leerán como secret del entorno correspondiente.
3. [x] Extender el contrato con `traffic.daily`, separado de `commerce`,
   manteniendo `null` y advertencias accionables cuando la fuente no responda.
4. [x] Conectar el panel y sus estados de carga/error/vacío en escritorio,
   tablet y móvil; no publicar un beacon administrativo ni exponer tokens al
   navegador.
5. [x] Añadir pruebas con respuestas sintéticas, timeout, datos incompletos,
   rangos de 1–31 días y ausencia de credenciales; verificar que el eje no se
   envuelva y que los eventos comerciales no cambien.
6. [x] Configurar la propiedad y ejecutar smoke autenticado en staging,
   confirmando el esquema RUM, permisos, fechas, visitas/vistas y rollback.

**Criterios de aceptación del corte local:**

- Las visitas/vistas reales se identifican por su fuente y rango; `No
  disponible` solo aparece cuando corresponde y nunca se reemplaza por cero
  inventado.
- La respuesta no contiene tokens, PII ni detalles internos y el navegador
  solo recibe datos allowlisted.
- La serie técnica y la comercial pueden coexistir sin alterar totales,
  snapshots ni idempotencia de Turso.
- La revisión de navegador confirma orientación de ejes, 7 días por defecto,
  rangos largos en una sola fila y ausencia de overflow en `393×852`.

**Criterios verificados del gate remoto:**

- La propiedad configurada en staging devuelve datos para un rango controlado;
  el Worker conserva el fallback ante timeout, error GraphQL o ausencia de
  datos.
- El secret no aparece en respuestas, logs ni bundle; solo el Worker accede a
  GraphQL y el navegador recibe la respuesta allowlisted.
- El panel autenticado y las rutas de Página web responden `200`; el smoke de
  la web pública separada conserva `200` en sus cuatro rutas de catálogo.

**Fuera de alcance:** migración de históricos, atribución de campañas,
producción, DNS, cambios en la web pública, nuevas métricas no definidas,
Workers Logs/Analytics Engine como sustitutos, y cualquier secreto o recurso
remoto sin aprobación específica.

**Rollback:** conservar el contrato actual con tráfico `null`, retirar el
adaptador/configuración del entorno y volver a la versión anterior del Worker;
los eventos comerciales y su esquema no se modifican. La tabla `0029` es
aditiva y puede permanecer sin ser consultada. La configuración remota de
staging se elimina o revoca por separado si el smoke falla.

### DEP-A3 / PUB-A5 — Extracción pública integrada y media R2 (staging ejecutado)

**Estado:** el 2026-09-08 (UTC) la workspace pública quedó integrada en la
baseline `agent/publish-catalog-updates` de `Alegark/CatalogoPubliex` mediante
los PR `#7` y `#8`; el SHA vigente es
`8cf75cec46896ef5a5b64dd2800b8f20f6f886e9`. El repositorio ya contiene
únicamente el storefront y su Worker/API público; la UI administrativa, API
privada, migraciones, runtime de Replit y servidor Vercel quedaron fuera. El
pipeline pasó boundary (30 módulos), typecheck, 15 tests del storefront y 6
del Worker, build Vite y Wrangler dry-run con 23 assets.

El Worker `publiex-web-staging` quedó desplegado desde ese SHA como versión
`224fdd93-055b-49ae-8273-6b010a5d47e8`, con `MEDIA_BUCKET` privado compartido,
`PUBLIC_MEDIA_MODE=r2` y scope `staging-private`. El smoke exacto comprobó el
shell público, las cinco lecturas allowlisted, rechazo de mutaciones y
parámetros, ausencia de rutas administrativas y 404 de media inexistente. La
base sigue sanitizada y sin relaciones públicas de media; por eso el 200 de
imagen real requiere el lote de datos de DEP-A4. La revisión visual de
escritorio y `393×852` del storefront sigue siendo válida porque este corte no
modificó componentes, estilos ni assets.

**Alcance del corte:**

1. [x] Extraer y limpiar la workspace pública sin copiar el shell administrativo
   ni secretos.
2. [x] Adaptar storefront, assets y Worker a las rutas `GET` allowlisted del
   catálogo, manteniendo mismo origen dentro de la aplicación pública.
3. [x] Integrar la cadena de cambios en la baseline pública y conservar ramas
   `main`/Vercel/Supabase como rollback.
4. [x] Revalidar pipeline, cabeceras, rechazo de mutaciones y responsive local/
   staging existente sin escribir datos de negocio.
5. [x] Promover el SHA integrado a `publiex-web-staging` mediante Wrangler y
   repetir el smoke contra esa versión exacta, conservando la versión
   `287dce32-4f4a-4399-ae6c-4809d551b9ad` como rollback.
6. [x] Definir e integrar por separado la política pública de imágenes/R2;
   el lote de migración y el cutover de `www.publiexmaracaibo.com` siguen
   pendientes en DEP-A4/DEP-A7.

Evidencia: `docs/verification/2026-09-08-public-extraction-local.md` y
`docs/verification/2026-09-08-public-media-staging-smoke.md`.

**Fuera de alcance:** cambiar Vercel, DNS, Access, Turso, secretos o
producción; copiar el inventario real; retirar la web actual; o marcar el
cutover público. El binding R2 de staging queda limitado a lectura pública
allowlisted y a las operaciones administrativas ya verificadas.

**Rollback:** mantener la versión activa de `publiex-web-staging`, la web
actual en Vercel/Supabase y `/catalog` administrativo. Después del deploy se
conserva la versión previa del Worker para rollback inmediato.

### F4-A2 — Smoke remoto del ciclo R2 en staging (ejecutado; histórico)

**Estado:** ejecutado y verificado en staging el 2026-09-01: el bundle quedó
promovido, el selector multipart real confirmó carga y preview, y los fixtures
acreditaron fallback, diálogo propio, compensación/idempotencia y reconciliación
durable con lote acotado y scope aislado. La contención local de un transporte
Turso no disponible está cubierta por pruebas; el gate padre sigue abierto para
una caída real solo si se exige, el lote/migración masiva y la política pública
de imágenes.
Evidencia del subcorte:
`docs/verification/2026-08-31-f4a2-product-media-staging-smoke.md`.

**Objetivo:** promover el código que ya pasó F4-A2a/b/c/d/e a un Worker de
staging con su bucket privado, comprobar el flujo extremo a extremo de productos
y banners, y conservar el Worker/base anteriores como rollback. La web pública,
Supabase, producción y el dominio definitivo no se tocan.

**Alcance del corte remoto:**

1. Publicar el commit aprobado mediante Wrangler, manteniendo Access,
   `publiex-admin-staging-v2`, el binding `MEDIA_BUCKET` y los secretos de
   staging separados.
2. Con datos ficticios, subir y previsualizar una imagen de producto mediante
   el selector multipart real; repetir una carga con fallo controlado; eliminarla
   y confirmar en Turso los estados `pending_delete`/`delete_failed` y la limpieza
   del objeto R2.
3. Crear un banner de prueba, subir su imagen, reemplazarla con `If-Match`,
   retirarla y eliminar lógicamente el banner. Confirmar que cada operación es
   idempotente, deja auditoría y no expone `r2_key` al navegador.
4. Comparar conteo, bytes y SHA-256 de los objetos temporales de la prueba;
   borrar únicamente esos objetos ficticios después de guardar la evidencia.
5. Ejecutar smoke autenticado en escritorio y móvil, revisar consola y
   overflow, y repetir el pipeline local antes de cualquier redeploy correctivo.
6. Ejecutar el cron real con un scope temporal aislado y restaurar el schedule
   estable después de verificar el lote y limpiar únicamente el fixture.

**Criterios de aceptación:**

- Access sigue siendo deny-by-default y las rutas privadas responden solo con la
  sesión autorizada.
- Producto y banner conservan la relación correcta después de recarga; una
  eliminación o reemplazo no deja referencias activas a objetos ausentes.
- Un fallo de R2 devuelve `503` sin revertir indebidamente Turso y el reintento
  con la misma clave completa la limpieza sin duplicar metadata.
- Los checksums y conteos del lote de prueba coinciden, no quedan objetos
  huérfanos y la evidencia no contiene credenciales ni PII.
- La versión anterior del Worker y la base de staging siguen disponibles para
  rollback; no se marca F4-A2 completo hasta aprobar la indisponibilidad de
  servicio (si se exige), el lote/migración y la política pública.

**Fuera de alcance:** migración masiva Supabase → R2, política anónima de
imágenes, extracción de `/catalog`, proveedor de correo, producción, DNS,
cuenta empresarial y eliminación de recursos de rollback.

**Rollback:** restaurar la versión anterior del Worker y sus bindings, conservar
la base v2 aislada, eliminar solo los objetos/filas ficticios identificados por
el manifest y documentar cualquier tombstone pendiente para reconciliación.

F3-A Comercial, F5-B2a, F5-B2b, F5-B2c, F5-B2d, F5-B2e, F5-B2f-PDF, F5-B2g-PDF, F5-B2i, F6-A Dashboard y F6-B
Informes quedan
cerrados localmente. F3-A Comercial conectó los tabs de la ficha de cliente a consultas
filtradas, métricas y estados responsive; evidencia en
`docs/verification/2026-08-26-f3a-customer-commercial-local.md`. F5-B2a dejó el
contrato, migraciones `0015`/`0016` y repositorio transaccional; F5-B2b expuso
rutas privadas y el cliente API; F5-B2c conectó métodos, saldo, listado por
pedido y registro USD/VES en el detalle responsive; F5-B2d conectó el listado
global con filtros y paginación; F5-B2e conectó recibos privados, snapshots y
preview; F5-B2f-PDF añadió la generación local A4 descargable de recibos y
F5-B2g-PDF hizo lo mismo para presupuestos, ambos paginados y con nombre
seguro a partir del snapshot. F5-B2i facilitó el compartir manual de presupuesto
y recibo por WhatsApp con compartir nativo o fallback de descarga y chat
prellenado, sin persistencia ni API. Evidencia en `docs/archive/payments-f5b2a/`, `docs/archive/payments-f5b2b/`,
`docs/archive/payments-f5b2c/`, `docs/archive/payments-f5b2d/` y `docs/archive/payments-f5b2e/`, además de
`docs/verification/2026-08-31-f5b2g-quote-pdf-local.md` y
`docs/verification/2026-09-02-f5b2i-whatsapp-document-share-local.md`.

F6-A agregó `GET /api/v1/dashboard`, agregaciones server-side y la UI conectada
sin fixtures; su evidencia está en
`docs/verification/2026-08-26-dashboard-local.md`. El eje semanal está
verificado localmente. El smoke autenticado de la versión actual en staging
comprobó métricas, actividad, moneda, navegación y viewport móvil; la revisión
de acciones que escriben datos queda como corte separado. F6-A1 corrigió el
destino de `Nuevo cliente` para abrir su modal directamente y verificó los
destinos de las demás acciones sin mutar datos. Evidencia remota en
`docs/verification/2026-09-02-dashboard-staging-smoke.md` y local en
`docs/verification/2026-09-02-dashboard-quick-actions-local.md`.

ORD-R1 añadió la confirmación explícita del aviso al marcar un pedido como
`Hecho` desde el listado y el detalle. `Ahora no` usa la mutación existente y
`Cancelar` la evita; `Enviar ahora` queda deshabilitado hasta definir y
autorizar el delivery transaccional. No hay proveedor, endpoint, migración,
outbox ni llamada externa. Evidencia local en
`docs/verification/2026-09-02-order-done-reminder-local.md`.

F6-B agregó `GET /api/v1/reports`, contratos estrictos y consultas server-side
para ventas, productos, clientes y pagos, además del preview conectado sin
fixtures. F6-C añadió CSV/XLSX reales y salida de impresión para guardar como
PDF. El smoke autenticado de las cuatro categorías y sus tres controles de
exportación por categoría quedó verificado en staging el 2026-09-01/02, con
datos sintéticos y sin persistir PDFs. Las
evidencias están en `docs/verification/2026-08-26-reports-local.md`,
`docs/verification/2026-08-27-reports-export-local.md`,
`docs/verification/2026-08-27-reports-xlsx-local.md` y
`docs/verification/2026-09-02-reports-export-staging-smoke.md`.

**F5-B2f-online remoto verificado en staging (2026-09-01):** el contrato, la
  migración `0027`, las rutas del Worker, la persistencia mediada, la lectura
  privada, la compensación y la limpieza de artefactos PDF quedaron verificados
  localmente y mediante un smoke autenticado de cotización sintética. La versión
  `2af8c578-05b1-42df-b1c6-058f9effdb7f` opera con Turso/R2 staging; el PDF se
  guardó, se leyó con la ruta privada, se comprobó por bytes/checksum, se retiró
  con modal propio y el fixture se limpió sin dejar filas activas. Evidencia en
  `docs/verification/2026-09-01-f5b2f-online-document-files-staging.md`. La
  reconciliación durable de tombstones de documentos ya está implementada y
  verificada en local; su promoción y smoke remoto, la selección remota de
  portada y la migración masiva R2 permanecen pendientes. El smoke autenticado
  de Informes ya está documentado por separado.
  F6-C ya cubrió CSV/XLSX reales y salida de impresión para guardar como PDF.

**Ajuste de decisión F5-B2f-PDF-on-demand (2026-09-01):** el smoke anterior
documenta un flujo histórico de persistencia de PDFs y no es el comportamiento
vigente para nuevas descargas. El código actual genera el PDF de forma
transitoria y responde `410 DOCUMENT_PERSISTENCE_DISABLED` a nuevas cargas;
`0027_document_files`, sus filas y la reconciliación se conservan hasta un
inventario remoto y una purga aprobada. La evidencia local está en
`docs/verification/2026-09-01-f5b2f-pdf-on-demand-local.md`.

**F5-B2f-PDF-on-demand promovido a staging (2026-09-01/02):** el Worker
`publiex-admin` quedó en el commit `431ba718e4dacee3a87c80fc275bafe87a504e45`,
versión `be2c24d9-be05-43f0-8066-bc8fe9a05691`, sin migraciones. El smoke
autenticado comprobó el preview y la descarga de una cotización sintética, la
ausencia de controles de persistencia y el ajuste móvil; el recibo remoto y la
llamada directa autenticada al POST `410` siguen pendientes porque staging no
tenía pedidos y no se creó un fixture adicional. Evidencia en
`docs/verification/2026-09-01-f5b2f-pdf-on-demand-staging-smoke.md`.

**SET-A2/A3/A4 promovido a staging (2026-09-01/02):** el Worker
`publiex-admin` quedó en el commit `2b0751e`, versión
`4b0b7adc-e4b7-43e4-84b2-c3cc950ee873`, sin migraciones. El smoke autenticado
confirmó `200` en las seis escrituras privadas de Configuración durante dos
guardados completos, persistencia de una preferencia sintética tras recarga y
restauración posterior al valor vacío. La UI ahora serializa las mutaciones para
evitar contención de Turso y la ruta legacy normaliza errores de transacción a
`503`. El viewport de 393 px no mostró overflow y los logs del navegador no
registraron `error`/`warn`. Evidencia en
`docs/verification/2026-09-02-settings-write-staging-smoke.md`.

SET-A1 — Configuración funcional quedó cerrado en local. Evidencia:
`docs/verification/2026-08-27-settings-local.md`. El corte cubre únicamente
`company.name` y `preferences.backup_enabled`; las demás secciones de
Configuración requieren contratos y cortes propios.

SET-A2 — Datos de empresa y documentos quedó cerrado únicamente en local.
Evidencia: `docs/verification/2026-08-27-settings-a2-local.md`. Incluye
`company_profile`, `document_settings`, secuencias independientes, IVA en basis
points, validación server-side, revisión optimista, auditoría, API privada y UI
responsive. R2, logos binarios, Turso remoto, staging, producción, Supabase,
la web pública y las demás secciones de Configuración permanecen fuera de este
corte.

SET-A3 — Recordatorios y métodos de pago quedó cerrado únicamente en local.
Evidencia: `docs/verification/2026-08-27-settings-a3-local.md`. Incluye la
migración aditiva `0020`, umbrales con límites, preferencia de recordatorio sin
envío, administración de métodos existentes sin cambiar moneda, cuentas y
referencias visibles sin secretos, desactivación segura, revisión optimista,
auditoría, endpoints privados, cliente TypeScript y UI responsive. Staging, R2,
Turso remoto, producción, Supabase, la web pública, integraciones, acceso y
backups/exportes siguen fuera de este corte.

SET-A4 — Acceso y exportes de configuración quedó cerrado únicamente en local.
Evidencia: `docs/verification/2026-08-27-settings-a4-local.md`. Incluye la
migración aditiva `0021`, preferencia de carpeta con revisión optimista,
auditoría, endpoint privado, cliente y UI responsive. Cloudflare Access conserva
la autoridad de identidad y sesión; no se crea una tabla `sessions`, no se
guardan secretos y el navegador decide la ubicación final de descargas. El
smoke autenticado en staging, la administración de dispositivos en Access y
las integraciones de infraestructura siguen pendientes. F5-B2f-online/F4-A2
continúan bloqueados por la aprobación separada de R2.

F5-A1a a F5-A1f y F5-B1a a F5-B1d están cerrados y operan en staging. F4-A2
continúa separado porque el lote/migración y la política pública requieren una
decisión operativa distinta; el selector y el reconciliador ya pasaron su smoke
de staging.

PUB-A1 dejó preparado el contrato y la lectura pública local del catálogo en
`GET /api/v1/catalog/categories`, `GET /api/v1/catalog/products`,
`GET /api/v1/catalog/products/:slug` y `GET /api/v1/catalog/exchange-rate`.
La ruta no usa Access, pero el Worker sigue siendo el único que consulta Turso
y aplica la allowlist; la web pública actual permanece intacta. PUB-A2 añadió
la UI y el carrito aislados en `/catalog`; esa ruta era transitoria y ya fue
extraída/adaptada a `Alegark/CatalogoPubliex` en DEP-A3/PUB-A5. El Worker
público, R2, URLs de entrega, staging y cutover conservan gates separados.
Evidencias:
`docs/verification/2026-08-28-pub-a1-catalog-read-local.md` y
`docs/verification/2026-08-28-pub-a2-catalog-ui-local.md`.

**Cortes posteriores a STG-A1:** F4-A2/R2, F5-B2f-online y el smoke de
  Informes ya superaron sus comprobaciones autorizadas de staging. El siguiente
  corte técnico puede ser el lote de migración R2, la promoción/smoke remoto del
  reconciliador durable de documentos o la validación de acciones del Dashboard,
  según la aprobación operativa. MKT-A4d es el corte online
independiente para proveedor y envío controlado. Ninguno se inicia
automáticamente: lote, proveedor, secretos, envío, staging o producción
requieren una aprobación nueva y explícita, además de un smoke controlado.
MKT-A4c ya cerró localmente el registro privado de consentimiento y la
preparación idempotente del outbox sin envío; MKT-A5 añadió las plantillas
reutilizables sin interpolación ni envío y MKT-A6 añadió el resumen local del
outbox. MKT-A4d añadió localmente el adaptador Gmail por OAuth, el despacho
explícito con pausa, el límite durable de 100 intentos en 24 horas UTC, el
reintento acotado, la recuperación de filas atascadas y los resultados
`unknown_outcome`; `EMAIL_DELIVERY_ENABLED` queda apagado por omisión. La
configuración OAuth, los secrets de staging y el smoke autenticado de un
mensaje quedaron verificados; el flag se apagó al terminar la prueba. La
atribución, rebotes, producción y cutover siguen pendientes. Evidencias:
`docs/verification/2026-09-02-mkt-a4d-gmail-local.md` y
`docs/verification/2026-09-02-mkt-a4d-gmail-staging-smoke.md`.

El subcorte local **MKT-A4a** dejó los contratos internos del Worker para
`EmailProvider`, mensajes, resultados, consentimiento y metadatos de outbox, con
validadores estrictos y pruebas. **MKT-A4b** añadió la migración aditiva `0024`,
consentimiento explícito, outbox idempotente, reintentos limitados, retención de
eventos y el adaptador `test` determinista. No hay endpoint/UI de envío, red,
credenciales ni proveedor real. Evidencia:
`docs/verification/2026-08-28-mkt-a4b-email-outbox-local.md`.
MKT-A4c añadió endpoints privados para consultar/actualizar consentimiento,
respuestas públicas sin `updated_by`, preparación idempotente de campañas y una
sección responsive en el editor. Solo crea/enfila trabajo en el outbox local;
no activa proveedor ni envía correo. Evidencia:
`docs/verification/2026-08-28-mkt-a4c-consent-preparation-local.md`.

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
- [x] **CUS-A1 — Resumen operativo de Clientes local:** el contrato y el
   repositorio agregan pedidos, comprado, saldo y última compra por cliente;
   la lista muestra los valores reales, aplica filtros de saldo/inactividad y
   conserva el layout alineado en escritorio y móvil. Evidencia:
   `docs/verification/2026-08-30-cus-a1-customer-metrics-local.md`.
- [x] **CUS-A2 — Filtros avanzados de Clientes local:** el contrato, cliente API
   y repositorio aceptan filtros combinables de saldo, inactividad, gasto y
   pedidos con validación estricta; la UI ofrece chips, fecha personalizada,
   umbrales, estados vacíos y composición responsive accesible. Mantiene el
   límite/paginación existente y no persiste preferencias ni añade migraciones.
   Evidencia: `docs/verification/2026-08-30-cus-a2-customer-filters-local.md`.
- [x] **CUS-A3 — Insights calculados de Clientes local:** la ruta privada
   `customers/:id/insights` suma unidades, agrega hasta cinco productos
   frecuentes a partir de snapshots de pedidos y devuelve la nota importante
   activa más reciente. La pestaña Resumen muestra los datos con estados de
   carga/error/reintento y layout responsive, sin migración ni escritura.
   Evidencia: `docs/verification/2026-08-30-cus-a3-customer-insights-local.md`.
- [x] **F6-A — Dashboard operativo local:** contrato y query estrictos,
   agregaciones server-side de métricas/ventas/pendientes/atención/actividad,
   cliente API tipado y UI sin fixtures con estados de carga/error/vacío,
   reintento y formato USD/VES. El eje X diario usa marcas semanales y conserva
   el último día del mes. El smoke autenticado de métricas, actividad, moneda,
   navegación y móvil pasó en staging. F6-A1 verificó localmente las acciones
   rápidas y su montaje de formularios/modales; la alta de `Nuevo cliente` ya
   tiene cobertura del handoff al cliente API y recarga. F6-A2 añade la
   persistencia local del alta mediante el Worker y SQLite efímera, un reintento
   idempotente, una recarga en un handler nuevo y la actualización de la
   atención de clientes inactivos. F6-A3 cubre localmente el conjunto de datos
   más amplio; el smoke remoto de mutaciones y volumen sigue pendiente.
   Evidencias:
   `docs/verification/2026-08-26-dashboard-local.md`,
   `docs/verification/2026-08-30-dashboard-weekly-axis-local.md` y
   `docs/verification/2026-09-02-dashboard-staging-smoke.md`,
   `docs/verification/2026-09-02-dashboard-quick-actions-local.md` y
   `docs/verification/2026-09-02-f6-a2-dashboard-action-persistence-local.md`.
- [x] **F6-A3 — Fixture amplio y controles independientes del Dashboard:**
   la base efímera con todas las migraciones cubre varios meses, pedidos
   `pending`/`done`/`delivered`, pagos parciales/completos, saldos, clientes
   activos/inactivos, cotizaciones y actividad. Las métricas, serie diaria,
   pendientes, cuatro alertas, actividad y oportunidades coinciden con
   consultas SQL independientes; febrero, marzo y abril conservan 28, 31 y
   30 días. No añade migraciones, datos remotos ni cambia umbrales. Evidencia:
   `docs/verification/2026-09-02-f6-a3-dashboard-wide-fixture-local.md`.
 - [x] **F6-B — Informes local:** contrato y validadores estrictos, consultas
    server-side de ventas/productos/clientes/pagos, filtros de período/categoría,
    comparaciones mensuales, métricas monetarias en enteros, cliente API y
    preview responsive sin fixtures. Evidencia:
    `docs/verification/2026-08-26-reports-local.md`.
  - [x] **F6-C — Exportación local de Informes:** CSV real con BOM, metadatos,
    KPIs, detalle, monedas y escape seguro para las cuatro categorías; salida
    de impresión preparada para guardar como PDF, estilos `@media print` y
  XLSX binario con paquete OOXML, descarga y protección contra fórmulas.
  El smoke autenticado de staging se documenta en el corte F6-B/C separado.
  Evidencia:
  `docs/verification/2026-08-27-reports-export-local.md` y
  `docs/verification/2026-08-27-reports-xlsx-local.md`.
- [x] **F6-B/C — Smoke autenticado de Informes y exportes en staging:** las
  categorías Ventas, Productos, Clientes y Pagos cargaron con el fixture
  sintético; CSV, XLSX y PDF bajo demanda se activaron en cada preview. Las
  cuatro pestañas conservaron sus controles en viewport `393×852` sin overflow
  y sin errores/advertencias del navegador. No se guardan PDFs ni se tocaron
  datos reales. Evidencia:
  `docs/verification/2026-09-02-reports-export-staging-smoke.md`.
- [x] **F6-B2 — Consistencia local de Informes con fixture amplio:** la base
  efímera con todas las migraciones cubre varios meses, clientes activos e
  inactivos, pedidos pendientes/hechos/entregados, pagos parciales/completos
  USD/VES, variantes, descuentos, artículos personalizados y saldos. Ventas,
  Productos, Clientes y Pagos coinciden con controles SQL independientes;
  Productos conserva su filtro por categoría y CSV/XLSX representan las
  mismas filas que el preview. No añade migraciones, datos remotos ni archivos
  PDF persistentes. Evidencia:
  `docs/verification/2026-09-02-f6-b2-report-consistency-local.md`.
- [x] **SET-A1 — Configuración funcional local:** nombre comercial y backup
   conectados al endpoint privado, defaults solo para claves ausentes, estados
   de carga/error/guardado, errores 401/404/409/503, responsive y retiro de
   LAN/sincronización local. Evidencia:
   `docs/verification/2026-08-27-settings-local.md`.
- [x] **SET-A2 — Empresa y documentos local:** perfil de empresa, IVA y textos
   predeterminados, secuencias independientes de cotización/pedido/recibo,
   migración aditiva `0019`, validación server-side, revisión optimista,
   auditoría, endpoints privados y UI responsive. Evidencia:
   `docs/verification/2026-08-27-settings-a2-local.md`.
- [x] **SET-A3 — Recordatorios y métodos de pago local:** umbrales con límites,
   preferencia sin envío automático, métodos existentes con moneda inmutable,
   orden/activación, cuentas y referencias visibles sin secretos, migración
   aditiva `0020`, repositorios transaccionales, endpoints privados, revisión
   optimista, auditoría, cliente TypeScript y UI responsive. Evidencia:
   `docs/verification/2026-08-27-settings-a3-local.md`.
- [x] **SET-A4 — Acceso y exportes local:** preferencia de carpeta con límite y
   revisión optimista, migración aditiva `0021`, repositorio transaccional,
   endpoint privado, cliente TypeScript y UI responsive; identidad y cierre de
   sesión delegados a Cloudflare Access sin sesiones propias. Evidencia:
   `docs/verification/2026-08-27-settings-a4-local.md`.
- [x] **WEB-A1 — Control privado de Página web local:** resumen derivado de
   Turso, tasa manual con historial/auditoría en centésimas de BsF, preferencia
   de publicación automática con revisión optimista, rutas privadas, cliente
   API y pestañas responsive sin mocks. No incluye publicación real, analíticas,
   banners ni R2. Evidencia:
   `docs/verification/2026-08-27-web-a1-local.md`.
- [x] **F4-A1 — Contrato, migración y repositorio de metadatos:** migración
   aditiva `0011_product_media`, contratos validados y repositorio transaccional
   para `media_objects` y `product_media`; cubre orden, portada activa, ALT,
   MIME, dimensiones, bytes, checksum SHA-256, clave R2 única, borrado lógico,
   conflictos de dominio y rollback. Evidencia:
   `docs/verification/2026-08-22-f4a1-product-media-metadata.md`.
- [x] **F4-A1b — API y gestor local de metadatos:** rutas privadas para listar,
   reordenar el conjunto activo, elegir portada, actualizar ALT y eliminar
  lógicamente; todas las mutaciones exigen `Idempotency-Key` UUID y devuelven
  la lista vigente. El editor de Productos muestra estado vacío/error/carga,
  datos técnicos, controles accesibles y layout responsive. No incluye carga
  de archivos, binding/bucket R2 ni URLs firmadas. Evidencia:
  `docs/verification/2026-08-28-f4a1b-product-media-api-ui-local.md`.
- [x] **F4-A2a — Preparación local de carga mediada:** el Worker valida
  `multipart/form-data`, MIME real, dimensiones, tamaño, nombre, checksum
  SHA-256 e idempotencia; genera claves de servidor, escribe mediante un store
  inyectado y compensa el objeto si falla Turso. Las pruebas usan SQLite en
  memoria y un store falso; no crean binding, bucket, URLs firmadas ni selector
  de archivos para la UI. Evidencia:
  `docs/verification/2026-08-28-f4a2-media-upload-policy-local.md`.
- [x] **F4-A2d — Compensación e idempotencia bajo fallo controlado local:**
   las rutas de carga de productos y banners se probaron con un fallo de
   persistencia inyectado después de escribir el objeto; devuelven 503,
   compensan el objeto, no dejan metadata/relación ni clave completada y
   aceptan reintentar la misma clave cuando vuelve la persistencia. La caída
   del borrado sigue cubierta por el motor común. No sustituye un fallo real de
   Turso/R2 en staging. Evidencia:
   `docs/verification/2026-08-30-f4a2-compensation-local.md`.
- [x] **F4-A2e — Ciclo de vida de media local:** el borrado de media de
   productos y el borrado lógico de banners marcan `pending_delete` dentro de
   Turso e intentan `R2.delete` después del commit. Los banners permiten
   reemplazo y retirada con `If-Match`, idempotencia y auditoría; un fallo de R2
   conserva `delete_failed` y se reintenta con la misma clave. Las respuestas de
   idempotencia creadas antes de este corte se normalizan al repetirlas después
   del despliegue. La UI incluye controles compactos de reemplazo/retirada. No
   sustituye el smoke remoto, la
   reconciliación durable, el lote/migración Supabase → R2 ni la política pública.
   Evidencia: `docs/verification/2026-08-31-f4a2-media-lifecycle-local.md` y
   decisión `docs/decisions/0012-media-lifecycle-cleanup.md`.
- [x] **Shell-A4 — Bloqueo de mutaciones sin conexión:** guardia común
   `fetchMutation`, error `OFFLINE` accionable, integración en todos los
   clientes de escritura y mensajes UI que conservan el formulario. No crea
   outbox ni reintenta automáticamente. Evidencia:
   `docs/verification/2026-08-28-shell-mutation-guard-local.md`.
- [ ] **F4-A2 — Adaptador y carga R2 online:** el subcorte de imágenes de
  productos ya tiene política local, store inyectable, bucket privado de
  staging, binding `MEDIA_BUCKET` con alcance `staging-private`, carga
  multipart mediada, persistencia `media_objects`/`product_media` y vista
  previa privada verificadas localmente. El roundtrip directo R2
  (put/get/hash/delete) pasó con 39 381 bytes y SHA-256 idéntico. En staging se
  verificaron una portada, fallback, diálogo propio, selector multipart real,
  compensación/idempotencia ante una restricción real de Turso y limpieza
  sintética. El reconciliador programado ejecuta lotes de 25, filtra por
  `MEDIA_BUCKET_SCOPE`, reintenta `delete_failed` y conserva tombstones ante
  errores; el cron real produjo `scanned=1, completed=1`. F4-A2c cubre la
  primera imagen y preview privado de banners localmente, F4-A2d cubre
  compensación e idempotencia bajo fallo controlado local y F4-A2e cubre el
  reemplazo/retirada coordinados con limpieza posterior al commit. La
  contención local de transporte Turso está cubierta por pruebas; F4-A2 sigue
  abierto para una caída real solo si se exige, el lote/migración y la política
  pública. No se marca todo como operativo hasta aprobar esos gates.
  Evidencias:
  `docs/verification/2026-08-29-f4a2-product-upload-ui-local.md`,
  `docs/verification/2026-08-30-f4a2-r2-binding-dry-run.md` y
  `docs/verification/2026-08-30-f4a2-r2-live-smoke.md`,
  `docs/verification/2026-08-31-f4a2-product-media-staging-smoke.md` y
  `docs/verification/2026-08-30-f4a2-banner-media-local.md` y
  `docs/verification/2026-08-30-f4a2-compensation-local.md` y
  `docs/verification/2026-08-31-f4a2-media-lifecycle-local.md`.
- [x] **UI-Alineación transversal — Banners y Plantillas:** el complemento
  local de listados cerró las dos superficies de tarjetas que faltaban:
  acciones de banners con zona estable y adaptación tablet/móvil, y acciones
  de plantillas en cuadrícula consistente con targets táctiles. No cambia
  contratos ni servicios externos. Evidencia:
  `docs/verification/2026-08-31-list-alignment-banners-templates-local.md`.
- [x] **Documentación de migración — inventario:** `scripts/export-inventory/README.md`
  ahora distingue explícitamente el scaffold SQLite histórico del flujo V1
  online. El flujo vigente queda limitado a snapshots, manifests, migraciones
  Turso y lotes R2 con aprobación operativa; no se habilitaron escrituras ni
  credenciales.
- [x] **Auditoría de cierre del roadmap:** se contrastaron capacidades locales,
  evidencia de pipeline y gates externos pendientes, diferenciando staging,
  producción, migración R2, proveedor de correo, extracción pública y
  persistencia de documentos. Evidencia:
  `docs/verification/2026-08-31-roadmap-completion-audit.md`.
- [x] **F8 — Auditoría local de seguridad:** Access/JWT, autorización por ruta,
  guardia de origen, cabeceras, validación de uploads, secretos y logs sin PII
  quedaron revisados con 16 pruebas focales y 73 pruebas de fallos/recuperación,
  verificación de estructura y escaneo del bundle. Rate limiting operativo,
  HSTS, alertas/retención de logs, proveedor de correo y smoke remoto
  permanecen en sus gates externos; no se marca F8 completo. Evidencia:
  `docs/verification/2026-08-31-f8-security-audit-local.md`.
- [x] **F8-A2 — Degradación local accionable:** fallos inyectados de Turso y R2
  conservan el contrato `ApiErrorBody` con `503 SERVICE_UNAVAILABLE` y
  `request_id`, sin mensajes internos, secretos ni PII; Dashboard e Informes
  ofrecen reintento y el editor de pedidos conserva el borrador ante un rechazo
  de guardado. Evidencia:
  `docs/verification/2026-09-02-f8-a2-degradation-local.md`.
- [x] **F8-A3 — Accesibilidad operativa:** `Modal` y `Drawer` gestionan foco
  inicial, trapping de `Tab`, `Escape` y restauración del foco; `Select` evita
  que las opciones del listbox entren al orden de tabulación; `Input`,
  `Textarea` y `Select` enlazan hints y errores por `aria-describedby`.
  Alta rápida de clientes y regresiones de pagos, marketing y cotización pasan
  localmente. Evidencia:
  `docs/verification/2026-09-02-f8-a3-accessibility-local.md`.
- [x] **F8-A4 — Controles visibles honestos y cierre seguro:** la auditoría
  confirma acciones reales de navegación, consulta, descarga, reintento y
  mutación en el administrativo; `Escape` no cierra alta de cliente, pago,
  cierre de cotización ni aviso de pedido mientras guardan. Preferencias de
  backup y delivery explican sus límites actuales. Evidencia:
  `docs/verification/2026-09-02-f8-a4-visible-controls-local.md`.
- [x] **F8-A5 — Integridad transversal de mutaciones privadas:** una matriz
  local cubre 17 familias contra orígenes externos, nueve validaciones de
  campos desconocidos antes de reservar idempotencia, replay seguro,
  `If-Match` obsoleto, auditoría posterior al éxito y rollback ante fallo de
  persistencia. También corrige la allowlist de `control/settings` y su error
  uniforme `VALIDATION_ERROR`. No añade tablas, secretos ni escrituras remotas.
  Evidencia:
  `docs/verification/2026-09-02-f8-a5-mutation-integrity-local.md`.
- [x] **F8-A6 — Integridad transversal de lecturas privadas:** 44 rutas
  representativas exigen identidad de Access y 41 variantes rechazan queries
  desconocidas o duplicadas antes de consultar Turso. Las listas conservan sus
  filtros, límites y paginación; las subrutas sin filtros declaran una query
  vacía. La matriz verifica allowlists exactas de 18 respuestas exitosas y no
  serializa credenciales, claves R2 ni detalles internos. No añade tablas,
  secretos ni escrituras remotas. Evidencia:
  `docs/verification/2026-09-02-f8-a6-private-read-integrity-local.md`.
- [x] **F8-A7 — Política de caché segura para lecturas privadas:** respuestas
  JSON exitosas y de error (401/400/503) declaran `Cache-Control: no-store` y
  `CDN-Cache-Control: no-store`, sin directivas `public` ni `s-maxage`; los
  binarios privados de imágenes y PDFs históricos conservan
  `private, max-age=300` para el navegador y bloquean almacenamiento en CDN.
  Las respuestas `204` de archivo también quedan sin almacenamiento. Las rutas
  públicas del catálogo conservan su comportamiento actual; no se añaden tablas,
  secretos, migraciones ni escrituras remotas. Evidencia:
  `docs/verification/2026-09-02-f8-a7-private-cache-local.md`.
- [x] **Preflight remoto F4-A2 (2026-09-01):** Wrangler y el bucket
  `publiex-admin-staging-private` están disponibles y Access mantiene el Worker
  protegido. El `.env` raíz sigue apuntando a la base histórica
  `publiex-admin-staging-alegark`, pero las variables del Worker en
  `apps/api-worker/.dev.vars` apuntan a `publiex-admin-staging-v2`; el plan de
  migración de solo lectura confirmó `0001`–`0026` aplicadas y sin pendientes.
  El smoke remoto verificó selector multipart real, portada privada, fallback,
  diálogo propio, compensación/idempotencia y cron de reconciliación con scope
  aislado. Se restauró la versión `5cb23f2a-ad3e-4901-9bb1-b072b1aeb620` con
  cron `*/5 * * * *`; el pipeline final y la evidencia ampliada se mantienen en
  `docs/verification/2026-08-31-f4a2-product-media-staging-smoke.md`.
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

- [x] **MKT-A2 — Vista previa server-side de audiencia:** contrato y validadores
   estrictos para segmentos `all`, 3/6/12 meses y días personalizados, gasto y
   pedidos mínimos, límites y paginación; repositorio Worker con agregación
   server-side, correo válido, fecha UTC del servidor y orden estable; ruta GET
   privada, cliente tipado y panel responsive con filtros combinables y estados
   de carga/error/vacío. No persiste filtros, no crea destinatarios, no envía
   campañas ni calcula atribución. Evidencia:
   `docs/verification/2026-08-28-mkt-a2-audience-local.md`.

- [x] **MKT-A3 — Persistencia de segmentos y snapshots:** migración aditiva
   `0023`, contrato `all`/`segment`/`manual`, filtro normalizado sin paginación,
   resolución completa server-side y snapshots atómicos en
   `campaign_recipients` al crear/actualizar; editor con resumen, conteo y acción
   `Usar en campaña`. Mantiene compatibilidad con borradores existentes y no
   envía correo. Evidencia:
   `docs/verification/2026-08-28-mkt-a3-segment-snapshots-local.md`.
- [x] **MKT-A4a — Contrato proveedor-neutral local:** tipos internos del Worker
   para `EmailProvider`, mensajes, resultados temporales/permanentes,
   consentimiento explícito y estados/metadatos de outbox; validadores estrictos
   y tests. No crea migración, no persiste consentimiento/outbox, no envía y no
   guarda credenciales. Evidencia:
   `docs/verification/2026-08-28-mkt-a4a-email-contract-local.md`.
- [x] **MKT-A4b — Política y outbox persistible local:** solo `subscribed` se
   encola y se comprueba antes del proveedor; `unknown`/`unsubscribed` quedan
   fuera. Retención de eventos 90 días, tres intentos con esperas 5/30 minutos
   y adaptador `test` sin red. Migración aditiva `0024`, repositorios,
   idempotencia, eventos y purga verificados en local. No incluye UI/API,
   proveedor real, credenciales, atribución, staging ni producción. Evidencia:
   `docs/verification/2026-08-28-mkt-a4b-email-outbox-local.md`.
 - [x] **MKT-A4c — Consentimiento y preparación local:** endpoints privados para
   listar/actualizar consentimiento y preparar una campaña desde snapshots, con
   respuestas públicas sanitizadas, idempotencia, estados de carga/error/vacío
   y revisión responsive en la UI. Solo encola destinatarios con consentimiento
   `subscribed`; no envía correo ni activa proveedor real. Evidencia:
   `docs/verification/2026-08-28-mkt-a4c-consent-preparation-local.md`.
 - [x] **MKT-A5 — Plantillas reutilizables locales:** migración aditiva `0026`,
   contrato y validación estrictos, CRUD privado con archivo lógico,
   activación, auditoría, idempotencia y revisión optimista; panel responsive
   con editor, estados explícitos y precarga segura en campañas. No interpola
   variables, envía correo ni configura proveedor. Evidencia:
   `docs/verification/2026-08-28-mkt-a5-templates-local.md`.
- [x] **PUB-A1 — Lectura pública controlada del catálogo:** contratos y
   validadores estrictos, repositorio de solo lectura y rutas públicas para
   categorías, productos paginados, detalle por slug y tasa vigente. Filtra
   activo/visible, relaciones activas y medios listos sin exponer campos
   internos; valida allowlist, límites, 404/400/503 y mantiene URLs de imágenes
   nulas hasta R2. Solo local, sin UI pública, R2, staging, producción ni
   migración de datos. Evidencia:
   `docs/verification/2026-08-28-pub-a1-catalog-read-local.md`.
- [x] **MKT-A4d — Proveedor y envío controlado online:** Sol medio decidió Gmail
   API gratuito por OAuth `gmail.send`; el corte local ya incluye el adaptador,
   activación/pausa idempotente, consentimiento revalidado, presupuesto de 100
   intentos/24 h UTC, tres intentos con esperas 5/30 min, recuperación de
   `sending` a `unknown_outcome`, cron `*/5 * * * *`, logs allowlisted y UI de
   confirmación/resultados. Se creó el proyecto OAuth de pruebas, se habilitó
   Gmail API, se cargaron secrets separados en staging y se ejecutó un smoke
   autenticado de un solo mensaje a `dagarcia2@urbe.edu.ve`, aceptado por Gmail
   el 2026-09-02 a las 22:05 UTC. El fallo de contexto del `fetch` global fue
   corregido con una prueba de regresión y desplegado solo en staging. La
   bandera de envío quedó desactivada y el rollback consiste en redeployar la
   versión anterior y no habilitar el flag. Evidencia:
   `docs/verification/2026-09-02-mkt-a4d-gmail-staging-smoke.md`.

MKT-A1c y el outbox local no envían correos ni calculan atribución comercial.
El proveedor real y el envío están habilitados únicamente en staging para
smokes autorizados; métricas avanzadas, rebotes, producción y cutover siguen
fuera hasta una autorización específica.

Los archivos temporales creados exclusivamente para un subcorte se eliminan al
cerrarlo, previa comprobación de su ruta. Se conservan código, migraciones,
tests, contratos, evidencia de `docs/verification/`, decisiones y este roadmap.

Esta ruta documental no autoriza crear recursos, modificar código, migrar datos,
hacer commit/push o desplegar.
