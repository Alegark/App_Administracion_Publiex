# SPECS.md — Publiex Administrativo

> **Estado:** Baseline técnica/funcional V1 online  
> **Última revisión:** 2026-09-04
> **Propósito:** Fuente principal de verdad para planificación e implementación con múltiples modelos/agentes.  
> **Documento visual complementario:** `docs/STYLE.md`.

---

## 0. Contrato para modelos y agentes

1. Este archivo define comportamiento, arquitectura, datos, alcance y reglas de negocio.
2. `docs/STYLE.md` define UX/UI, responsive y presentación visual.
3. No ampliar alcance silenciosamente.
4. Si falta una decisión, usar `TODO/DECISION` en vez de inventarla.
5. No convertir el proyecto en POS, ERP, sistema contable ni sistema de inventario.
6. Priorizar siempre: rapidez, pocos clics, integridad de datos, seguridad web, responsive, mantenibilidad y recuperación ante fallos.
7. El dueño trabaja prácticamente solo; el software debe reducir trabajo administrativo.
8. No añadir formularios, estados o pasos por “completitud empresarial”.
9. Dinero, descuentos, numeración y snapshots históricos son reglas críticas.
10. Antes de tocar el sitio público existente, auditar el repositorio actual de Publiex.

### Autoridad

La jerarquía documental y el protocolo de lectura mínima están definidos una
sola vez en `AGENTS.md`. Este archivo no define estado, orden de ejecución ni
metodología de agentes; contiene requisitos estables del producto.

---

# 1. Objetivo

Crear **Publiex Administrativo**, una aplicación web responsive y online que centralice:

- clientes;
- cotizaciones/presupuestos;
- pedidos;
- pagos;
- productos y categorías;
- descuentos por cantidad;
- seguimiento operativo básico;
- marketing por correo;
- informes;
- administración de la página pública;
- tasa de cambio;
- analíticas web;
- publicación coordinada del catálogo;
- copias de seguridad.

El sistema **NO es POS** y **NO gestiona inventario completo**.

V1 requiere Internet para la operación administrativa. Puede instalarse como PWA
y cachear el shell, pero no promete escrituras offline ni sincronización posterior.
Ante pérdida de conexión debe bloquear únicamente las acciones dependientes de
datos, conservar el formulario en memoria cuando sea seguro y explicar que la
operación todavía no fue guardada.

---

# 2. Contexto operativo real

Flujo habitual:

1. Cliente llega desde Instagram, WhatsApp o relaciones previas.
2. Puede consultar el catálogo público.
3. El carrito público termina enviando el pedido por WhatsApp.
4. El dueño conversa con el cliente.
5. Puede crear directamente un pedido o primero una cotización.
6. Publiex puede mandar a cortar acrílico a un proveedor externo.
7. Publiex realiza dobleces/armado localmente.
8. Producto queda hecho.
9. Cliente completa pago según acuerdo.
10. Se entrega/retiro.

V1 no crea pedidos automáticamente desde WhatsApp. El registro es manual y debe ser muy rápido.

---

# 3. Arquitectura objetivo V1

## 3.1 Stack principal

### Frontend

- React + TypeScript.
- Aplicación web responsive, instalable como PWA cuando aporte valor.
- Workers Static Assets y Worker/API en el mismo origen, según el spike aprobado.
- Misma interfaz funcional desde Windows, macOS, tablet y teléfono.

### Backend

- Cloudflare Worker con API HTTP versionada.
- Reglas críticas fuera de componentes React y agrupadas en módulos server-side testeables.
- Autenticación, autorización, validación, idempotencia y auditoría antes de persistir.

### Base operativa

- Turso Cloud es la única fuente operativa autoritativa V1.
- Incluye catálogo, configuración y datos privados administrativos.
- Supabase permanece temporalmente como producción actual y rollback, no como destino final.
- El navegador nunca recibe el token administrativo de Turso.

### Archivos

- Cloudflare R2 almacena imágenes de productos, banners y documentos.
- Turso guarda claves de objeto y metadatos, nunca Base64 ni binarios grandes.

### Web pública

- Sigue siendo la experiencia para clientes.
- El administrativo y el catálogo comparten contratos, identidad de marca y datos
  autorizados; no comparten sesiones, credenciales ni políticas de acceso.
- El panel `/admin` antiguo se retira solo después del cutover aprobado.

### Separación de superficies y despliegues

La web pública y el administrativo son aplicaciones independientes. Cada una
tiene su propio frontend, Worker/API en el mismo origen, hostname, configuración
y pipeline de despliegue:

- web pública: repositorio `Alegark/CatalogoPubliex`, Worker lógico
  `publiex-web-{environment}` y producción en
  `https://www.publiexmaracaibo.com`;
- administrativo: repositorio `App_Administracion_Publiex`, Worker lógico
  `publiex-admin-{environment}` y producción en
  `https://admin.publiexmaracaibo.com`.

"Mismo origen" se aplica dentro de cada aplicación; no autoriza compartir un
bundle, origen o política de acceso entre ambas. El administrativo exige el
login Auth0 del Worker/BFF; Cloudflare Access queda como rollback durante el
cutover y no se combina con Auth0. La web pública permanece anónima y consume
únicamente la allowlist de `GET /api/v1/catalog/*` y el POST versionado de
captura de cotización descrito en COT-A2. Los dos Workers pueden
coordinar Turso y R2 dentro del mismo entorno, pero mantienen secretos,
bindings, telemetría y deploys separados. La decisión y su plan de cutover están en
`docs/decisions/0011-separated-public-admin-deployments.md`.

## 3.2 Flujo de confianza

```text
Navegador/PWA
      |
      | sesión segura
      v
Cloudflare Worker/API
      |             |
      v             v
Turso Cloud      Cloudflare R2
```

- El cliente solo conoce endpoints públicos/controlados.
- El Worker aplica roles y reglas por operación.
- Turso no se consulta directamente desde código distribuido al navegador.
- Las cargas R2 usan API o URLs firmadas con alcance y expiración mínimos.

## 3.3 Disponibilidad online

V1 no implementa SQLite operativo, outbox local, Turso Sync ni resolución de
conflictos offline. Si la conectividad falla:

- indicar `Sin conexión` o `Servicio temporalmente no disponible`;
- no confirmar como guardada una mutación que no llegó al servidor;
- conservar los campos del formulario durante la sesión cuando sea seguro;
- permitir reintento explícito e idempotente;
- mantener accesible contenido estático cacheado sin confundirlo con datos vigentes.

## 3.4 Contrato uniforme de errores

Toda respuesta de error JSON del Worker conserva la forma:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Los parametros no son validos.",
    "request_id": "...",
    "issues": [
      { "field": "month", "rule": "format", "message": "Usa AAAA-MM." }
    ]
  }
}
```

- `code` pertenece a la allowlist de `ApiErrorCode`.
- `message` es seguro para mostrar al administrador y está limitado a 240
  caracteres; nunca incluye SQL, tokens, cabeceras ni PII innecesaria.
- `request_id` permite correlacionar el fallo con logs sin enviar el cuerpo de
  la solicitud.
- `issues` es opcional y solo aparece en `VALIDATION_ERROR`; cada incidencia
  identifica un `field`, una `rule` (`required`, `format`, `range`, `length`,
  `unsupported` o `conflict`) y un mensaje accionable. Se limita a 20 entradas.
- Los consumidores deben tolerar que `issues` no exista y no deben inferir un
  guardado exitoso a partir de una respuesta de error.
- El Worker filtra y acota las incidencias antes de serializarlas; las rutas no
  exponen detalles internos del repositorio.

# 4. Escritorio, tablet y móvil por web

## 4.1 Una aplicación responsive

No crear aplicación móvil nativa ni servidor LAN. La misma aplicación web usa:

- los mismos contratos y reglas;
- las mismas plantillas/documentos;
- composición de escritorio para alta densidad;
- recomposición móvil, no reducción de tablas desktop.

## 4.2 Acceso

- Producción usa HTTPS y dominio empresarial.
- El usuario autenticado puede entrar desde cualquier red autorizada.
- Sesiones, dispositivos, revocación y recuperación se definen en el spike de seguridad.
- No usar mDNS, IP local, QR de pairing LAN, UPnP ni port forwarding.

## 4.3 Entornos

- `staging`: cuenta personal, datos ficticios o sanitizados y URLs temporales.
- `production`: cuenta empresarial Publiex, datos reales, secretos nuevos y dominio final.
- Cada entorno tiene un Worker público y otro administrativo, con assets,
  configuración, credenciales y URLs independientes. Dentro del entorno ambos
  coordinan el Turso autoritativo y los buckets R2 aprobados; staging y
  producción nunca comparten bases, buckets o secretos.
- La infraestructura debe recrearse desde configuración versionada; los secretos no se exportan.

---

# 5. Diseño del core

Separar lógicamente:

- dominio;
- persistencia;
- publicación web y archivos;
- documentos;
- email;
- backups;
- auth/autorización;
- UI.

Servicios sugeridos:

- `CustomerService`
- `ProductService`
- `QuoteService`
- `OrderService`
- `PaymentService`
- `ExchangeRateService`
- `DocumentService`
- `MarketingService`
- `ReportService`
- `MediaService`
- `BackupService`
- `WebAnalyticsService`
- `AuthService`
- `SessionService`

---

# 6. API web

Recomendación:

- REST JSON versionado: `/api/v1/...`
- contrato OpenAPI o equivalente;
- cliente TypeScript tipado/generado;
- escritorio y móvil consumen el mismo contrato.
- todo endpoint privado exige sesión y autorización server-side;
- CORS, CSRF, rate limiting e idempotencia se definen explícitamente;
- Turso y R2 solo son accesibles desde el backend autorizado.

La API valida:

- permisos;
- estados;
- descuentos;
- dinero;
- numeración;
- snapshots;
- relaciones;
- integridad.

---

# 7. Principios de datos

## 7.1 IDs

Usar IDs no dependientes de secuencia para entidades creadas desde la web y para
registros que deban conservar su identidad durante importaciones o restauraciones.

Preferencia: UUID, idealmente UUIDv7 o equivalente sortable.

Números humanos de documentos son independientes del ID interno.

## 7.2 Dinero

**Nunca usar float/double para dinero.**

Usar enteros en unidades menores o decimal exacto.

Monedas V1:

- USD;
- VES;
- USDT.

USDC no viene preconfigurado, pero puede añadirse después.

## 7.3 Fechas

- timestamps internos UTC;
- mostrar hora local configurada;
- conservar fecha comercial cuando aplique.

## 7.4 Conservación y retención de históricos

Conservar históricos por defecto y usar estado/archivo cuando existan
relaciones:

- producto activo/inactivo;
- pedido conservado;
- pagos conservados;
- auditoría de correcciones.

Las cotizaciones cerradas tienen la excepción explícita de RET-A1/RET-A2: solo el
propietario puede configurar una política de retención, y el proceso aprobado
puede purgar de forma irreversible las cotizaciones `closed` que cumplan su
plazo, gracia y exclusiones. Las cotizaciones abiertas, convertidas o
vinculadas a un pedido se conservan.

## 7.5 Auditoría

Registrar automáticamente:

- pedido creado/modificado;
- cantidad/precio cambiado;
- pago agregado/modificado;
- cambio de estado;
- cotización convertida/cerrada;
- producto actualizado;
- tasa actualizada;
- publicación web;
- restauración de backup.

No pedir explicación manual en cada cambio.

---

# 8. Entidades/tablas sugeridas

## Seguridad
- `users`
- `roles`
- `permissions`
- `user_roles`
- `role_permissions`
- `authorized_devices`
- `sessions`

## Empresa/configuración
- `company_profile`
- `app_settings`
- `document_sequences`
- `exchange_rates`
- `payment_methods`
- `banks`

## Clientes
- `customers`
- `customer_notes`

## Catálogo
- `categories`
- `products`
- `product_variants`
- `product_images`
- `product_keywords`
- `quantity_discounts`

## Cotizaciones
- `quotes`
- `quote_items`
- `quote_attachments`
- `quote_events`

## Pedidos
- `orders`
- `order_items`
- `order_events`

## Pagos
- `payments`

## Marketing
- `email_templates`
- `marketing_campaigns`
- `campaign_recipients`
- `email_outbox`

## Infraestructura
- `media_objects`
- `publication_jobs` si el spike demuestra que se necesita una cola durable
- `backup_history`
- `audit_log`
- `business_events`

## Web
- `website_settings`
- configuración de publicación y referencias R2.

---

# 9. Clientes

Tipos:

- Persona
- Empresa

Persona puede identificarse con:
- cédula;
- RIF.

Empresa:
- razón social;
- nombre comercial opcional;
- RIF.

Campos recomendados:

- id;
- type;
- name/legal_name;
- trade_name;
- document_type;
- document_number;
- phone;
- whatsapp_available;
- whatsapp_phone (legacy, solo lectura/compatibilidad);
- email;
- address;
- city;
- created_at;
- updated_at.

La creación rápida debe pedir lo mínimo.

Regla canónica de contacto V1:

- `phone` es el único teléfono nuevo y se persiste normalizado en formato
  E.164;
- `whatsapp_available` expresa la declaración operativa de que ese teléfono se
  usa en WhatsApp;
- `whatsapp_phone` queda como campo legacy de lectura/compatibilidad y no se
  duplica ni se escribe en altas o ediciones nuevas;
- V1 no verifica que una cuenta exista en WhatsApp: la acción solo construye el
  enlace manual aprobado cuando hay teléfono válido y disponibilidad declarada.

### Google Contacts para Clientes (GC-A1–GC-A3 local)

La conexión opcional de Google Contacts usa una cuenta comercial dedicada por
entorno cuando sea posible y, si la agenda es mixta, un grupo comercial
seleccionado por `resourceName`. La dirección es únicamente Google Contacts →
Publiex: People API se consulta con `contacts.readonly`, nunca se escribe en
Google y nunca se integra la API de WhatsApp. People API no indica si un número
fue usado en WhatsApp, por lo que `whatsapp_available` inicia en `false` y solo
puede marcarse mediante una selección explícita dentro de la confirmación.

El Worker conserva una réplica mínima, ejecuciones y propuestas; no guarda la
respuesta cruda, fotos, notas ni campos no allowlisted. Cada alta, vínculo,
actualización o baja de origen exige preview, normalización, deduplicación,
revisiones actuales, idempotencia y confirmación explícita. Desconectar revoca
si es posible y elimina material de token sin borrar Clientes, vínculos ni
auditoría. El refresh token permanece cifrado con AES-GCM en Turso y la clave
solo existe como secret de Worker por entorno.

La capacidad está restringida inicialmente a `owner_admin` con
`customers.contacts.manage` resuelto por el directorio interno de Access. El
flujo Auth0 vigente no entrega aún ese permiso al Worker y debe fallar cerrado
hasta que una decisión posterior defina esa frontera. El refresco programado
reutiliza el cron existente y fija aproximadamente doce horas desde la última
sincronización exitosa; nunca aplica Clientes en segundo plano.

Ficha calculada:

- total histórico comprado;
- cantidad de pedidos;
- unidades compradas;
- saldo pendiente;
- última compra;
- productos frecuentes;
- notas;
- notas importantes;
- actividad reciente.

### CUS-A1 — Resumen operativo de la lista (local)

La lista privada de clientes expone un resumen calculado server-side junto con
los campos básicos de identificación. Cada `CustomerSummary` incluye:

- `order_count`: cantidad de pedidos asociados al cliente;
- `total_spend_minor`: suma histórica de `orders.total_minor` en centésimos de
  USD;
- `balance_minor`: suma de saldos pendientes en centésimos de USD;
- `last_purchase_date`: la última `business_date` de sus pedidos o `null` si no
  tiene pedidos.

El Worker agrega estas métricas desde `orders` por `customer_id` y solo lista
clientes no archivados. La respuesta de resumen no incluye dirección, ciudad,
notas ni otros datos privados de la ficha. Los valores monetarios permanecen en
enteros y la UI los presenta con la moneda activa; cero se muestra como
`Sin saldo` en la columna correspondiente. Las pestañas `Con saldo` y
`+6 meses sin comprar` usan esos mismos campos y conservan el estado vacío
cuando no hay coincidencias.

Este corte está verificado únicamente en local con datos sintéticos y sin
migración nueva: no cambia la ficha de detalle, no crea una base local, no
despliega a staging ni modifica la web pública.

### CUS-A2 — Filtros avanzados de la lista (local)

La lista privada permite combinar filtros server-side sin alterar el resumen de
la ficha ni exponer datos privados. La consulta admite:

- `balance=positive` para clientes cuyo saldo agregado sea mayor que cero;
- `inactive_months=3|6|12`, calculado con la fecha UTC del Worker;
- `inactive_before=AAAA-MM-DD` para un corte de inactividad personalizado;
- `min_spend_minor` en centésimos de USD y `min_orders` como enteros no
  negativos.

Todos los filtros presentes se combinan con `AND`. Las pestañas `Con saldo` y
`+6 meses sin comprar` usan los mismos parámetros; un filtro avanzado de
inactividad sustituye el umbral de seis meses de la pestaña. Un cliente sin
pedidos tiene `last_purchase_date = null` y se considera inactivo para estos
filtros. `inactive_months` y `inactive_before` son mutuamente excluyentes.

El parser rechaza parámetros desconocidos o duplicados, fechas imposibles,
umbrales fuera de rango y valores monetarios no enteros. Los valores se
normalizan antes de llegar al repositorio y los archivados quedan excluidos.
La UI presenta chips con estado seleccionado, campos de umbral y fecha solo
cuando corresponde; no usa `<select>` nativo para este conjunto de filtros.
En móvil los controles se apilan y los botones conservan un objetivo táctil de
44 px como mínimo.

Este corte conserva el límite/paginación existentes y no persiste preferencias
de filtros, no añade exportes ni migraciones y está verificado únicamente en
local con datos sintéticos. Staging, producción, la web pública y el archivo
masivo de contactos permanecen fuera de alcance.

### CUS-A3 — Insights calculados de la ficha (local)

La pestaña `Resumen` consulta `GET /api/v1/customers/:id/insights` mediante
Access y muestra datos derivados de relaciones históricas sin permitir
escrituras ni exponer credenciales. La respuesta cerrada contiene:

- `units_purchased`: suma entera y no negativa de `order_items.quantity` de
  los pedidos asociados al cliente;
- `frequent_products`: hasta cinco nombres de producto de los snapshots de
  pedido, ordenados por unidades descendentes, pedidos descendentes y nombre
  estable; cada elemento incluye `product_name`, `units_purchased` y
  `order_count`;
- `important_note`: la nota activa marcada como importante y actualizada más
  recientemente, o `null`.

El Worker calcula los agregados server-side desde `orders`, `order_items` y
`customer_notes`; no crea una tabla ni duplica datos. Los pedidos sin líneas
devuelven cero y una lista vacía. Las notas archivadas no se consideran. La
respuesta es privada y allowlisted, y el cliente rechaza formas o números
fuera de contrato.

La UI conserva estados de carga, error con reintento y vacío; el resumen
presenta las unidades, una lista compacta de productos frecuentes y la nota
importante solo cuando existe. El bloque se reorganiza a una columna en móvil
sin scroll horizontal. Este corte está verificado únicamente en local con
datos sintéticos; staging, producción, R2 y la web pública permanecen fuera de
alcance.

### Venta/pedido sin cliente registrado

Permitido.

`customer_id` puede ser null tanto en cotizaciones como en pedidos. La identidad
comercial puede ser una de estas cuatro opciones:

- cliente existente, resolviendo en el servidor el snapshot vigente aunque no
  tenga teléfono o correo;
- contacto temporal, guardando nombre obligatorio y datos opcionales solo en el
  snapshot de la cotización o pedido;
- sin cliente/contacto, con todos los campos de identidad en null;
- crear cliente nuevo desde el editor y continuar como cliente existente.

Un registro sin cliente no puede mezclar datos parciales de identidad. Si se
elige esa opción, nombre, teléfono, correo, documento y dirección se persisten
como null. El contacto temporal nunca crea una ficha CRM por sí solo.

Los listados, recibos, pagos, dashboard, vistas previas y PDFs presentan
`Sin cliente asignado` cuando el snapshot es null. Convertir una cotización sin
cliente a pedido conserva null y no fabrica un nombre.

---

# 10. Productos y catálogo

## 10.1 Administración

Toda administración de productos/categorías pasa a la aplicación web
administrativa. No se administra desde la web pública.

La página pública deja de ser lugar principal para:

- crear;
- editar;
- activar/desactivar;
- cambiar precio;
- editar categoría;
- tamaños;
- ofertas.

## 10.2 Estructura observada en el catálogo actual

Fuente incorporada:

- `Exportacion_Datos/export-productos-publiex-2026-08-10.xlsx`;
- perfil y mapping detallado: `docs/data/PRODUCT_CATALOG_MODEL.md`;
- web pública: `https://www.publiexmaracaibo.com/`;
- repositorio: `https://github.com/Alegark/CatalogoPubliex`;
- baseline funcional auditada: rama `agent/publish-catalog-updates`, 36 commits por delante de `main` al 2026-08-10;
- informe de evidencia: `docs/spikes/current-publiex-audit.md`.

Conteos verificados:

- 36 productos;
- 7 categorías;
- 99 variantes;
- 59 imágenes;
- 76 asociaciones de palabras clave;
- 8 ofertas por cantidad.

Preservar al migrar:

- nombre;
- categoría;
- precio base;
- descripción;
- imágenes;
- tiempo de entrega;
- `Stock` como disponibilidad pública simple: `0` significa por encargo y un valor positivo comunica unidades disponibles;
- variantes, cuyo campo legacy se llama `Tamaño`;
- precio por variante;
- medidas;
- grosor;
- color;
- palabras clave;
- ofertas por cantidad.

No hay slugs duplicados ni relaciones huérfanas en el XLSX.

El código actual confirma variantes, especificaciones, precios gratuitos,
descuentos fijos por unidad, categorías, keywords, imágenes y disponibilidad.
El inventario Supabase/storage está en
`docs/spikes/current-supabase-inventory.md`; continúan abiertos únicamente los
defaults de importación/publicación y las excepciones listadas en la sección 48.

## 10.3 Tamaños y variantes

La tabla se denomina `product_variants` porque “Tamaño” representa medidas, formatos, orientación, niveles, acabados, reparaciones o conjuntos.

La web actual guarda estas variantes en el JSON `products.sizes` con `name`, `price`, `measurements`, `acrylicThicknessCm` y `acrylicColor`. Ese contrato se usa como fuente de migración; el administrativo nuevo lo normaliza en `product_variants` para consultas, publicación y evolución segura.

Cada variante puede tener:

- nombre/etiqueta;
- orden;
- medidas;
- precio;
- grosor;
- color;
- estado activo futuro.

`measurements` se conserva como texto en V1. No parsear automáticamente `ancho x alto x profundidad`: solo 21/99 variantes tienen el campo y los formatos son heterogéneos.

Normalizar grosor de cm a mm conservando el origen de migración: 0,2 cm = 2 mm; 0,3 cm = 3 mm.

No todos los productos tienen variantes. `escalera` y `juego-de-bases` usan precio base sin variante en la exportación actual.

No crear “Duplicar tamaño” V1.

### Precio base y precio de variante

- conservar `products.base_price` como precio explícito/fallback;
- si se selecciona una variante, su precio predefinido prevalece;
- un precio exacto de `0 USD` es válido para un servicio gratuito y debe mostrarse como `Gratis`, nunca como error ni dato faltante;
- en una variante gratuita se guarda `0` como importe, no `null` ni texto;
- no derivar automáticamente “Desde” del mínimo hasta resolver las excepciones documentadas;
- no corregir silenciosamente diferencias durante migración.

Excepciones actuales:

- `hablador-pared-atornillado`: base 4 USD, primera variante 3 USD;
- `reparacion-cubos`: base 10 USD, variante gratuita `Pega` 0 USD; diferencia válida confirmada por el dueño;
- `carteleras-14`: base 80 USD, primera variante 70 USD.

## 10.4 Activo vs visible web

Son conceptos distintos.

### Activo internamente
Controla si se ofrece normalmente en el administrativo.

### Mostrar en página web
Switch fácil:

```text
Mostrar en página web [ON/OFF]
```

Campo sugerido: `is_web_visible`.

Un producto puede estar activo internamente y no publicarse en web.

### Disponibilidad pública simple

La web actual usa `stockQuantity` únicamente para comunicar disponibilidad:

- `0`: `Por encargo`;
- mayor que cero: unidades disponibles.

El administrativo puede conservar esta señal como `web_available_quantity` o nombre equivalente. No implica movimientos de inventario, kardex, reserva automática ni existencias de materia prima.

## 10.5 Producto personalizado

Desde pedido/cotización:

- descripción;
- cantidad;
- precio.

Por defecto no entra al catálogo.

Después se puede ofrecer:

`Guardar como producto para futuras ventas`.

Si se acepta, abrir editor de producto con datos precargados y conservar el pedido/cotización actual.

## 10.6 Descuentos por cantidad

**No porcentajes.**

Monto fijo USD **por unidad**.

```text
10+ -> -5 USD/unidad
20+ -> -8 USD/unidad
50+ -> -12 USD/unidad
```

Regla invariante: se aplica solo el nivel más alto alcanzado. No acumulativo.

Ejemplo: 25 unidades, reglas 10+ = -5 y 20+ = -8 => aplica -8 USD/u.

El sistema:

- calcula automáticamente;
- muestra descuento claramente;
- permite ajuste manual por admin;
- guarda snapshot del descuento aplicado.

## 10.7 Descuento general

Permitir descuento manual sobre la venta/cotización completa.

V1: monto fijo, no porcentaje.

## 10.8 Precio manual

Producto tiene precio predefinido, pero admin puede modificarlo al crear pedido/cotización.

Guardar precio aplicado como snapshot.

---

# 11. Cotizaciones / presupuestos

Cotización es opcional.

Flujos válidos:

```text
Cliente -> Pedido
```

o:

```text
Cliente -> Cotización -> Pedido
```

Estados:

- `open` / Pendiente
- `converted` / Convertida
- `closed` / Cerrada/no concretada

La vigencia comercial y la retención técnica son reglas distintas. Una
cotización abierta no se cierra automáticamente y una cotización convertida
conserva su relación con el pedido. Las cotizaciones cerradas pueden entrar en
una política administrativa de retención; la purga nunca alcanza cotizaciones
abiertas, convertidas o vinculadas a un pedido.

## Retención de cotizaciones cerradas (RET-A1 / RET-A2)

La política es exclusiva del propietario y ofrece `1`, `3`, `6`, `12`, `24`
meses o `Nunca`; el valor inicial recomendado es `3` meses. El plazo total se
calcula en UTC desde `closed_at`, con ajuste calendario para fin de mes. El
aviso es una segunda configuración independiente con opciones `7`, `15`, `30`
o `60` días; su valor inicial recomendado es `30` días. La fecha final
`retention_purge_at` siempre es `closed_at + retention_months`; el proceso
diario marca la cotización como pendiente en `purge_at - grace_days`, con tope
en `closed_at`. Después de esa fecha, un lote transaccional de hasta 50
cotizaciones elimina la fila y sus dependencias comerciales. Cambiar la
política conserva la fecha ya fijada de las cotizaciones pendientes y solo se
aplica a nuevas marcas. Reabrir una cotización antes de la purga la excluye,
limpia la fecha efectiva y restaura el estado activo de retención.

El proceso usa el cron existente con una guarda de una ejecución por día UTC y
un flag independiente para detener nuevas marcas y purgas. Conserva para
siempre el número en `quote_number_history`, un registro mínimo sin PII y un
agregado mensual de importes/conteos. Los PDFs relacionados se convierten en
tombstones para la limpieza R2 existente; los guards COT-A3 se invalidan por
cascade. El borrado final es irreversible y no se aplica a cotizaciones
vinculadas a órdenes.

Cuando la gracia supera el plazo total, el aviso se fija al mismo `closed_at`.
Si la política cambia a `Nunca`, el scheduled handler no marca ni purga: los
pendientes quedan suspendidos y conservan su `retention_purge_at` ya
comunicado. Al reactivar una política, la ejecución retoma esas fechas
persistidas y solo marca nuevas cotizaciones con la política vigente. La API
expone `retention_paused` y `pending_purge_count` para que Settings muestre el
estado suspendido. El flag apagado detiene el scheduled handler completo y no
restaura filas purgadas.

## Cierre sugerido

Default: 3 días, configurable.

Después del umbral:

- sugerir revisión;
- no cerrar automáticamente;
- permitir cerrar una;
- selección múltiple;
- cerrar seleccionadas;
- abrir una específica para modificar.

## Convertir a pedido

Copiar sin reescritura:

- cliente;
- productos;
- tamaños;
- cantidades;
- descripciones;
- precios;
- descuentos;
- observaciones relevantes.

## Captura pública desde el carrito (COT-A2)

El clic de llevar a WhatsApp puede crear una cotización `open` numerada con
origen `web`, actor `system:public-web`, sin cliente, contacto ni datos de
identidad. La cotización conserva los productos, descuentos, IVA y precios
calculados por el servidor. Después el administrativo puede asignar un cliente
existente, crear uno en contexto, guardar un contacto temporal, mantenerla sin
cliente/contacto, cerrarla o convertirla a pedido usando los flujos existentes.

La web pública envía `POST /api/v1/catalog/quote-checkouts` con contrato v1
estricto e `Idempotency-Key` UUID v4. La solicitud solo contiene líneas por ID,
cantidad, factura, moneda visible y el total USD mostrado como detector de
cambio; el servidor nunca acepta precios, descuentos, actor o cliente desde el
navegador. La validación exige producto publicado y activo, además de
pertenencia de la variante cuando se envía. `web_available_quantity` igual a
`0` o `null` significa `Por encargo`: sigue siendo una línea cotizable y no se
interpreta como producto inexistente. La respuesta es una allowlist pública
con referencia, importes, tasa visible cuando aplique y líneas confirmadas;
nunca incluye snapshots, auditoría, usuario, cliente, correo o teléfono.

El alcance usa el scope de idempotencia `public-quote-checkout:v1`, normaliza
líneas repetidas y conserva el resultado público mínimo para replay. Un replay
devuelve la misma referencia aunque después cambie el catálogo o se edite la
cotización. El límite inicial es 16 KiB, 1–50 líneas y 1–1000 unidades por
línea. La interfaz de rate limit distribuido queda preparada, pero su recurso
remoto requiere un gate separado; si falta, la captura responde 503.

`PUBLIC_QUOTE_CAPTURE_ENABLED=false` es el valor inicial y conserva el envío
manual previo. Con la captura habilitada, el CTA público sigue mostrando
`Enviar pedido al WhatsApp`: el navegador crea la captura silenciosamente,
genera una clave nueva para cada clic completado y abre WhatsApp en la misma
pestaña con `Pedido #<referencia>` y el resumen confirmado. No se persiste ni
se reutiliza una cotización completada en el navegador, de modo que el
siguiente clic deliberado crea una nueva oportunidad; el carrito se conserva
ante errores. Un 409 de precio muestra el nuevo total para aceptación
explícita; no se crea la cotización hasta que el usuario reintenta con ese
importe. No existe GET público por referencia.

## Guard comercial de repetición pública (COT-A3)

Con `PUBLIC_QUOTE_DUPLICATE_GUARD_ENABLED=true`, el Worker público entrega una
cookie técnica first-party aleatoria con `Secure`, `HttpOnly`, `SameSite=Lax` y
`Path=/`. Solo envía al RPC el SHA-256 de esa cookie; no se guardan cookies,
IP, User-Agent ni huellas de hardware. El servidor calcula la huella canónica
con los `productId`, `variantId`, cantidades, `needsInvoice` y el total USD
validado, sin usar la moneda de visualización.

La tabla acotada de guardas conserva el resultado público de la primera
cotización durante diez minutos. Para el mismo navegador y huella no se
consume secuencia ni cuota diaria, se devuelve la misma referencia y el
checkout abre WhatsApp normalmente. Cambiar producto, variante, cantidad,
factura o total validado, usar otro navegador o superar la ventana permite una
nueva cotización. La reclamación y finalización de la guarda suceden dentro de
la transacción Turso que crea la cotización; las solicitudes concurrentes
comparten una sola referencia. Una limpieza limitada elimina guardas vencidas.

El argumento RPC de contexto es opcional para permitir desplegar primero el
administrativo y después el público. `PUBLIC_QUOTE_DUPLICATE_GUARD_ENABLED=false`
mantiene una cotización por clic y deja intactas las guardas y cotizaciones ya
creadas. El límite distribuido de cinco intentos por sesenta segundos y la
cuota global de cien cotizaciones por día permanecen vigentes.

## Numeración configurable y renumeración de cotizaciones (NUM-A1)

Las secuencias tienen prefijo, relleno y próximo número configurables antes de
emitir el primer documento. La Configuración etiqueta el último campo como
`Próximo número a emitir`; si el último número externo fue 150, se ingresa 151.
Después de emitir un documento, prefijo y relleno quedan bloqueados. El
próximo número solo puede avanzar y debe producir un número que no esté en el
historial de la secuencia.

Cada cotización conserva su UUID interno y puede usar la acción administrativa
`Cambiar número` en estado abierta, cerrada o convertida. Solo la ruta privada
autorizada para owner/admin acepta un entero positivo y una razón obligatoria;
el servidor aplica el prefijo y relleno vigentes. La confirmación muestra el
número anterior y el nuevo. En una cotización convertida el número del pedido
permanece intacto.

`quote_number_history` es append-only, reserva cada número emitido o
renumerado y se backfillea con las cotizaciones existentes. El historial no se
elimina al borrar una cotización. La reclamación del número, el cambio de
`quotes.document_number`, la revisión optimista, el avance de secuencia cuando
corresponde, la actualización del resultado de replay COT-A3 y la auditoría
son una única transacción idempotente. Los conflictos únicos o de revisión no
consumen número ni dejan cambios parciales.

Los PDFs y mensajes anteriores mantienen el número con el que fueron emitidos;
los documentos futuros leen el número actual y la UI advierte esta diferencia.
La acción no renumera pedidos ni recibos.

---

# 12. Plantilla de presupuesto

Referencia principal: `Presupuesto-00004.pdf`.

Conservar tanto como sea práctico:

- encabezado/identidad;
- número;
- fecha;
- datos del cliente;
- moneda;
- productos agrupados por categoría;
- cantidad;
- descripción;
- precio unitario;
- precio total;
- forma de pago;
- tiempo de entrega;
- condiciones;
- subtotal;
- descuentos;
- IVA;
- total;
- datos de pago;
- footer;
- página referencial con imágenes.

### Segunda página

Opcional.

Puede incluir:

- imágenes de productos;
- referencias de diseño;
- adjuntos de personalizados.

Permitir más páginas si hay múltiples referencias.

### IVA

Valor por defecto actual: 16%, pero configurable y activable/desactivable por documento.

No hardcodear 16% como regla permanente.

### Preview

Flujo:

```text
Editar -> Vista previa -> Exportar / Enviar
```

---

# 13. Pedidos

Registro manual y rápido.

## Estado operativo

Estados principales:

- `pending` — Pendiente
- `done` — Hecho
- `delivered` — Entregado

**Pendiente NO es problema ni alerta.**

Puede mostrar `hace X días` solo como información.

## Corte solicitado

No es estado principal.

Flag opcional:

`cut_requested = true/false`.

Debe poder filtrarse.

No obligar flujo registrado -> corte -> elaboración -> hecho.

## Edición posterior

Admin puede modificar incluso después de Hecho/Entregado.

Caso real: 10 unidades -> cliente agrega 5 -> mismo pedido pasa a 15.

Al modificar:

- recalcular descuentos;
- recalcular total;
- recalcular saldo;
- registrar evento automático.

---

# 14. Pagos

Producción y pago son estados independientes.

Estado de pago calculado:

- Pendiente
- Parcial
- Pagado

Un pedido admite:

- 0 pagos;
- 1 pago;
- múltiples pagos;
- varios métodos;
- varias monedas.

Casos habituales:

- 50% inicial + 50% final;
- 100% inicial;
- 100% final;
- múltiples abonos.

Métodos iniciales configurables:

- Efectivo USD
- Efectivo Bs.
- Pago móvil
- Transferencia bancaria
- USDT

Bancos configurables.

Para USDT, Binance puede guardarse como plataforma/cuenta si se desea. No exigir red/hash.

### Entrega con saldo

Si se marca Entregado con saldo:

- advertir;
- permitir continuar al admin.

No bloquear.

---

# 15. Tasa de cambio

La tasa se actualiza manualmente desde el administrativo y queda disponible para
la web pública desde la misma fuente autorizada en Turso.

Cada pago/documento que use conversión guarda snapshot histórico.

Nunca recalcular históricos con tasa actual.

Guardar:

- valor;
- fecha;
- fuente;
- momento de aplicación.

---

# 16. Recibos

Documento de recibo para ventas/pagos.

Debe incluir:

- branding Publiex;
- número correlativo;
- cliente si existe;
- productos;
- cantidades;
- precios;
- descuentos;
- total;
- pagos;
- saldo;
- tasa histórica si aplica;
- preview;
- PDF;
- correo;
- WhatsApp manual.

Plantilla final de recibo: `TODO/DECISION` si no existe referencia definitiva.

## Implementación local vigente

El preview de recibo cuenta con un exportador local determinista que consume
únicamente el snapshot inmutable del recibo. Genera un PDF 1.4 en formato A4
con encabezado Publiex, columnas numéricas alineadas, totales, pie y
paginación; la descarga usa un nombre sanitizado y no confirma ninguna
escritura en servicios remotos. El navegador puede aportar el logo de la
interfaz; si no está disponible se usa un fallback vectorial para que el
documento siga siendo válido.

Este exportador no guarda Base64 ni binarios en Turso, no sube objetos a R2 y
no cambia la secuencia ni el snapshot del recibo. La misma regla aplica a
presupuestos: los datos comerciales, importes y snapshots son persistentes; el
PDF se construye en memoria únicamente cuando el usuario lo descarga, imprime
o solicita una entrega. El archivo que el usuario guarda en su dispositivo no
es almacenamiento de la aplicación.

El flujo vigente no ofrece `Guardar en documentos` ni crea nuevas filas de
`document_files` u objetos PDF en R2. La migración `0027_document_files` y las
rutas autenticadas de lectura/contenido/retirada se conservan temporalmente
solo para artefactos históricos creados antes de esta decisión. El POST de
nuevas cargas responde `410 DOCUMENT_PERSISTENCE_DISABLED` antes de leer el
multipart o tocar Turso/R2. La inventariación y purga de esos artefactos
históricos requieren un corte operativo separado y no eliminan los documentos
comerciales.

El preview local de presupuestos permite seleccionar hasta cuatro imágenes
listas de los productos incluidos mediante sus rutas privadas de contenido, o
adjuntar temporalmente una imagen autorizada desde el dispositivo. La selección
es opt-in y vive solo mientras el preview está abierto: al descargar o imprimir
el PDF se añade una segunda página de referencias visuales y el archivo local no
se incorpora al catálogo ni se persiste como media. Si una imagen no puede
cargarse, se omite sin invalidar el PDF principal. La selección remota de
portada, su reconciliación y cualquier migración masiva de archivos siguen
requiriendo el gate online correspondiente.

El preview también ofrece compartir manualmente el presupuesto o recibo por
WhatsApp cuando el snapshot contiene un teléfono válido. En móvil intenta usar
el compartir nativo con el PDF temporal; si la plataforma no admite archivos,
descarga ese mismo resultado y abre un enlace `wa.me` con un mensaje
prellenado. La acción no integra la API de WhatsApp, no comprueba la existencia
de la cuenta, no persiste el PDF y no envía el documento automáticamente.

---

# 17. Numeración

Secuencias separadas por tipo de documento.

Formato esperado con ceros a la izquierda, ej. `00004`.

Si último = `00008`, siguiente = `00009`.

Persistente entre reinicios.

No usar ID primario como número de documento.

Configurable desde Configuración con advertencia y sin permitir duplicados.
Después de la primera emisión, el prefijo y el relleno no cambian; el próximo
número solo avanza. Las correcciones de cotización se registran en un historial
append-only y no liberan números anteriores.

---

# 18. Dashboard

Objetivo: decir qué importa sin pedir trabajo adicional.

Métrica principal:
- total vendido del mes.

Secundarias:
- por cobrar;
- pedidos pendientes;
- hechos por entregar.

Gráfico principal:
- barras diarias del mes;
- 28–31 barras finas;
- labels espaciados;
- tooltip diario;
- rangos largos agrupados por semana/mes.

Secciones:

- pedidos pendientes;
- necesita atención;
- actividad reciente;
- oportunidades comerciales simples.

“Necesita atención” puede incluir:

- hechos sin entregar tras umbral;
- saldos pendientes;
- cotizaciones > umbral;
- clientes inactivos;
- errores críticos de publicación o servicios externos.

Pendiente de producción por sí mismo no es problema.

---

# 19. Recordatorio al marcar Hecho

Al marcar Hecho:

```text
¿Enviar aviso por correo ahora?
[Enviar ahora] [Ahora no]
```

Si `Ahora no`:

- guardar estado;
- sugerir recordatorio después del plazo configurable.

No enviar automáticamente sin confirmación V1.

---

# 20. WhatsApp V1

No integrar WhatsApp API ni webhooks en este corte. COT-A2 agrega una captura
server-side de la cotización antes de abrir el enlace manual; no envía el
mensaje por cuenta propia ni considera el clic una venta.

Funciones:

- abrir chat del cliente;
- prellenar texto cuando sea posible;
- facilitar envío manual de presupuesto/recibo.
- crear una cotización abierta desde el carrito público cuando la captura esté
  habilitada, conservando el carrito y permitiendo reabrir el enlace después;
- mantener el flujo manual existente cuando la captura esté deshabilitada.

Desktop:
- abrir WhatsApp Web/app;
- facilitar archivo para adjuntar manualmente.

Móvil:
- usar compartir archivo si navegador/plataforma lo permite;
- fallback: descargar PDF + abrir chat.

Preparar interfaz `WhatsAppProvider` para futuro.

---

# 21. Email V1

Crear abstracción `EmailProvider`.

V1:

- proveedor/configuración definidos en implementación;
- prueba de envío;
- cola;
- estados enviado/error;
- reintentos razonables;
- UI no bloqueante.

Credenciales y secretos nunca se persisten en Turso ni se envían al navegador.
Usar secretos del entorno de Cloudflare Worker y referencias no sensibles cuando
una entidad de configuración deba indicar qué integración está activa.

`MKT-A4` local queda definido con una política explícita: solo el estado de
consentimiento `subscribed` permite encolar; `unknown` y `unsubscribed` se
excluyen y se vuelven a comprobar antes de llamar al proveedor. Los eventos de
entrega se conservan 90 días. Hay tres intentos totales, con espera de 5 minutos
antes del segundo y 30 minutos antes del tercero. El primer adaptador es
`test`, determinista y sin red.

El subcorte MKT-A4a dejó los contratos internos del Worker para esa frontera:
`EmailProvider`, mensaje normalizado, resultado aceptado/rechazado,
consentimiento explícito y metadatos de outbox. MKT-A4b añade localmente la
migración `0024_email_outbox.sql`, repositorios de consentimiento/outbox,
transiciones persistidas, retención y el adaptador `test`. Estos componentes no
exponen secretos, no realizan solicitudes externas y no habilitan envíos reales.
MKT-A4c añade localmente endpoints privados para listar/actualizar el
consentimiento y preparar una campaña desde sus snapshots, además del cliente y
una UI que muestra estados de carga/error/vacío, opciones `unknown`/`subscribed`/
`unsubscribed` y el resultado de preparación. Preparar solo inserta filas
`queued` elegibles en el outbox; no llama a un proveedor ni envía correo. La
UI/API de envío, el proveedor real, la recuperación de filas `sending`, la
atribución y el smoke online siguen siendo trabajo posterior y requieren
aprobación separada.

---

# 22. Marketing

Canal V1 principal: correo.

WhatsApp permanece manual.

Segmentación:

- todos;
- selección manual;
- sin comprar 3 meses;
- 6 meses;
- 12 meses;
- inactividad personalizada;
- gasto histórico >= X;
- rango de gasto;
- cantidad de pedidos >= X;
- filtros combinables.

## Sugerencias comerciales

Por reglas, sin IA obligatoria.

Ejemplos:

- cliente valioso inactivo;
- gasto histórico alto;
- cliente frecuente;
- uso frecuente de promoción por cantidad.

Reglas de descuento sugerido configurables.

Nunca aplicar descuento automáticamente.

## Campañas

Guardar:

- nombre;
- fecha;
- filtros/segmento;
- destinatarios concretos;
- asunto;
- mensaje;
- canal;
- estado por destinatario;
- error.

Permitir todos / segmento / selección manual.

Dashboard puede mostrar pocas oportunidades con acción a Marketing.

## Vista previa de audiencia (MKT-A2)

Antes de guardar o enviar una campaña, el administrativo puede consultar una
audiencia calculada por el backend. La consulta acepta `todos`, inactividad de
3/6/12 meses calendario o días personalizados, gasto histórico mínimo y
cantidad mínima de pedidos; los filtros se pueden combinar y paginar. El
servidor usa la fecha UTC propia, excluye clientes archivados y exige un correo
utilizable para la lista de destinatarios potenciales.

Esta vista previa es de solo lectura: no persiste el segmento, no crea
destinatarios, no envía mensajes y no atribuye respuestas o compras. La
confirmación, snapshots, consentimiento, proveedor y outbox se implementan en
cortes posteriores.

## Persistencia de segmentos y snapshots (MKT-A3)

Una campaña en borrador puede seleccionar `all`, `segment` o `manual`:

- `all` resuelve todos los clientes activos que tengan un correo utilizable;
- `manual` conserva los clientes escogidos explícitamente;
- `segment` conserva un filtro normalizado con segmento de inactividad, gasto
  mínimo y pedidos mínimos. La paginación de la vista previa nunca se guarda.

Al crear o actualizar una campaña segmentada, el Worker vuelve a resolver el
  filtro completo con la fecha UTC del servidor y congela en
  `campaign_recipients` los clientes activos con correo válido, junto con su
  nombre y correo de ese momento. Los cambios posteriores del cliente no
  alteran el snapshot existente; una actualización explícita de la campaña
  vuelve a resolverlo y reemplaza sus destinatarios dentro de la misma
  transacción. El navegador no calcula destinatarios ni accede directamente a
  Turso.

Este corte no incluye proveedor de correo, outbox, consentimiento, envío,
resultados de entrega, atribución comercial, infraestructura R2, staging ni
producción.

## Plantillas reutilizables (MKT-A5 local)

Las plantillas son contenido reutilizable para campañas en borrador. El Worker
mantiene la tabla `email_templates` y expone una superficie privada para listar,
crear, editar, activar/desactivar y archivar lógicamente plantillas. Cada fila
conserva `name`, `subject_template`, `body_template`, `is_active`, `revision`,
`created_at`, `updated_at` y `archived_at`; las respuestas nunca incluyen
secretos ni credenciales.

- Las altas y cambios exigen validación server-side, `Idempotency-Key` UUID y
  auditoría; las ediciones y el archivo exigen `ETag`/`If-Match` para evitar
  sobrescribir cambios concurrentes.
- Solo se listan plantillas no archivadas. Archivar es reversible únicamente
  mediante una decisión posterior; no se destruyen filas ni se borran datos en
  cascada.
- El asunto y el cuerpo pueden contener texto multilínea y marcadores literales
  para una futura interpolación, pero MKT-A5 no los evalúa, no ejecuta HTML ni
  realiza sustitución de variables. El contenido se presenta como texto y se
  conserva su salto de línea.
- `Usar en campaña` copia asunto y cuerpo al borrador del navegador; no crea
  destinatarios, no cambia snapshots y no envía mensajes. La campaña sigue
  siendo la autoridad de sus destinatarios y estados.
- El corte es local y sin red externa: no incluye proveedor, credenciales,
  envío, resultados, atribución, R2, staging ni producción.

## Resultados de campañas (MKT-A6 local)

El Worker expone un resumen privado por campaña a partir de las tablas
`campaign_recipients`, `email_outbox` y `email_delivery_events`. La respuesta
incluye el total de destinatarios y la partición consistente entre `queued`,
`sending`, `sent`, `error` y `not_queued`, además de los eventos aceptados,
fallos temporales, fallos permanentes y la última actividad registrada.

- La consulta exige una campaña existente, identidad de Access y una respuesta
  allowlisted; el navegador nunca recibe credenciales ni accede directamente a
  Turso.
- `not_queued` representa destinatarios del snapshot que todavía no tienen una
  fila de outbox, por ejemplo por consentimiento no elegible o porque la
  preparación aún no se ejecutó.
- Marketing muestra los contadores en un panel responsive con estados de carga,
  error/reintento y sin prometer envío externo.
- El corte es local: no incorpora proveedor real, aperturas, clics, respuestas,
  compras atribuidas, R2, staging ni producción. Los eventos de entrega siguen
  sujetos a la retención definida por MKT-A4.

---

# 23. Informes

Categorías principales:

- Ventas
- Productos
- Clientes
- Pagos

Cotizaciones no requieren módulo principal V1.

## Ventas

Principal:
- total vendido.

Secundarias:
- total cobrado;
- total pendiente;
- cantidad de pedidos.

No ticket promedio como KPI V1.

Filtros:

- hoy;
- semana;
- mes;
- últimos meses;
- año;
- rango personalizado.

## Comparación de meses

Permitir período principal + múltiples comparaciones.

Ejemplo:

```text
Principal: Agosto 2026
Comparar: Enero 2026, Febrero 2026
```

Mostrar diferencia individual contra cada mes.

## Productos

- más unidades;
- mayor facturación;
- menos vendidos;
- ventas por producto;
- descuentos por cantidad más usados;
- filtro por categoría.

No ranking general obligatorio por tamaño.

## Clientes

Rankings distintos:

- mayor dinero gastado;
- mayor cantidad de pedidos;
- mayor cantidad de unidades.

Además:

- nuevos;
- inactivos;
- saldo pendiente.

## Pagos

- por método;
- por período.

## No incluir

No crear análisis principal “ventas por día de la semana”.

## Preview/export

```text
Informe -> filtros -> vista previa -> exportar si desea
```

Formatos:

- PDF
- XLSX
- CSV

Mostrar solo formatos útiles para cada informe.

---

# 24. Módulo Página web

Tabs:

- Resumen
- Analíticas
- Tasa de cambio
- Publicación
- Banners

## Resumen

- estado de publicación/API;
- tasa publicada;
- última actualización;
- métricas web disponibles.

## Analíticas

Preservar las visualizaciones/estadísticas que ya maneja el proyecto web.

La rama activa contiene `AnalyticsAdmin.tsx`, la ruta API `analytics.ts` y
persistencia de eventos en `analytics-events.ts`. Antes de portar, documentar
eventos, rangos y agregaciones. Sustituir la dependencia de Vercel Analytics por:

- Cloudflare Web Analytics para visitas, rutas, origen, dispositivo y Web Vitals;
- Workers Analytics/Logs para observabilidad técnica;
- eventos comerciales propios en Turso para producto, carrito, WhatsApp,
  cotización y compra atribuida.

No inventar nuevos eventos sin definir nueva instrumentación.

### WEB-A3 — contrato comercial vigente

El primer corte local de esta pestaña documenta y valida únicamente dos eventos
propios: `add_to_cart` (con `product_slug`, snapshot de nombre/categoría,
variante opcional, cantidad y monto en centavos USD) y `whatsapp_checkout` (con
conteo de artículos y monto potencial en centavos USD). El catálogo los envía a
`POST /api/v1/catalog/analytics/events`; el endpoint no recibe PII y usa
`event_id` como clave idempotente. El administrativo consulta
`GET /api/v1/web/analytics?days=N` detrás de Access, con rangos de 1–31 días y
selecciones visibles de Hoy, 3 días, 7 días (predeterminado), 30 días, Mes actual
y Personalizado.

La respuesta separa `traffic` de `commerce`. Mientras Cloudflare Web Analytics
no esté conectado, `traffic.visitors` y `traffic.pageviews` son `null` y el
estado es `not_configured`; la UI debe decir “No disponible”, no cero. Los
agregados comerciales incluyen totales, serie diaria con ceros para días sin
eventos, ranking de productos y fuentes declaradas. La vista presenta la serie
diaria en una única fila, con el día en el eje horizontal y la cantidad de eventos
en el eje vertical; en móvil solo el área interna del gráfico puede desplazarse
horizontalmente cuando hay más puntos. Mientras no exista una serie diaria de
Cloudflare Web Analytics, el gráfico titula Actividad diaria y representa eventos
comerciales confirmados, no visitas inventadas. La atribución de cotizaciones/
compras y las visitas de producto quedan fuera hasta definir su instrumentación.
Evidencia base: `docs/verification/2026-09-04-web-a3-analytics-local.md`.
Revisión visual: `docs/verification/2026-09-04-web-a3-chart-local.md`.

### WEB-A4 — fuente técnica opcional de tráfico

El corte local añade un adaptador server-side para la API GraphQL de Cloudflare
Web Analytics. El Worker lo crea únicamente cuando están configurados los
secretos `CLOUDFLARE_ANALYTICS_API_TOKEN`, `CLOUDFLARE_ANALYTICS_ACCOUNT_TAG` y
`CLOUDFLARE_ANALYTICS_SITE_TAG`; `CLOUDFLARE_ANALYTICS_HOSTNAME` es opcional
para acotar el filtro. El navegador nunca recibe el token ni accede a GraphQL.

La consulta usa el dataset RUM `rumPageloadEventsAdaptiveGroups` para el rango
UTC solicitado (1–31 días). Cada día se mapea a una entrada `traffic.daily`:
`sum.visits` alimenta `visitors` y `count` alimenta `pageviews`; los días sin
grupo se rellenan con cero para conservar un eje estable. La semántica de
visitas depende de la propiedad Web Analytics y debe confirmarse en el smoke
remoto antes de marcar el gate operativo.

`traffic.status` puede ser `not_configured`, `unavailable` u `ok`. En los dos
primeros casos `visitors` y `pageviews` permanecen `null`, se emite una
advertencia allowlisted y el panel conserva el gráfico de eventos comerciales.
Con `ok` y una serie no vacía, el panel cambia explícitamente a “Visitas por
día”, muestra la leyenda “Visitas” y mantiene las métricas comerciales en su
propia serie. Los errores de HTTP, GraphQL, esquema, fechas duplicadas o
timeout (4 s por defecto) se degradan a `unavailable` sin filtrar detalles
internos. No se persisten históricos técnicos ni se mezclan con snapshots o
idempotencia de Turso.

La configuración de cuenta, propiedad, permisos y esquema RUM es un gate de
staging separado. Hasta completarlo, WEB-A4 solo acredita contrato, fallback,
seguridad de respuesta, pruebas sintéticas y revisión responsive local.

## Publicación

Estados UX:

- Publicado
- Procesando
- Error
- Sin conexión

Acciones:

- verificar estado;
- volver a publicar si corresponde;
- reintentar.

No mostrar logs técnicos salvo diagnóstico.

## Corte WEB-A1 implementado localmente

La pantalla consume contratos privados del Worker para el resumen, la tasa y
la preferencia de publicación automática. La tasa se persiste en centésimas de
BsF por USD (`10050` representa `100.50 BsF`) y cada cambio conserva historial,
fuente, fecha, revisión optimista y auditoría. El estado y las métricas de
publicación se derivan server-side desde Turso.

Analíticas y publicación real permanecen como cortes posteriores y sus pestañas
siguen mostrando un estado explicativo, nunca datos simulados. El corte local
WEB-A2a conecta la pestaña Banners con el CRUD de metadatos y el reordenamiento;
F4-A2c añade la primera carga y preview privados mediante R2; F4-A2e añade el
reemplazo y la retirada coordinados de media existente. Las URLs anónimas y la
publicación pública siguen condicionadas a cortes posteriores.

## Banners — WEB-A2a y F4-A2c local

El panel privado administra una lista ordenada de banners no eliminados. Cada
registro conserva título, subtítulo opcional, producto opcional, enlace seguro,
posición, visibilidad, revisión y fechas. Las rutas privadas permiten listar,
crear, editar, activar/ocultar, eliminar lógicamente y reordenar; las mutaciones
usan `Idempotency-Key`, `If-Match` cuando corresponde y dejan auditoría.

El corte F4-A2c añade carga mediada para la primera imagen de un banner mediante
`POST /api/v1/web/banners/{banner_id}/media`. El Worker exige Access, valida
`multipart/form-data`, MIME real, dimensiones, tamaño, nombre, checksum e
idempotencia; genera la clave `banners/{banner_id}/{media_id}/{filename}` y
persiste en Turso los metadatos y la asociación `banners.media_id` dentro de la
misma transacción. Si la metadata no se puede confirmar, elimina el objeto R2
recién creado.

F4-A2e permite reemplazar la imagen con
`PUT /api/v1/web/banners/{banner_id}/media` e `If-Match`, o retirarla con
`DELETE /api/v1/web/banners/{banner_id}/media/{media_id}`; ambas operaciones
exigen idempotencia UUID. La relación nueva se confirma junto con el
`pending_delete` de la anterior y el Worker intenta borrar el binario anterior
solo después del commit. Si R2 falla, conserva `delete_failed` y responde 503
para que el mismo request pueda reintentarse sin duplicar la mutación. El
borrado lógico del banner usa el mismo protocolo.

El administrativo entrega esa imagen únicamente mediante
`GET /api/v1/web/banners/{banner_id}/media/{media_id}/content`, también
protegido por Access y limitado a la relación activa. La UI ofrece un selector
accesible cuando no hay imagen, una vista previa lazy con ALT y fallback cuando
la hay, y controles compactos para reemplazar o retirar la media existente.
Este avance está verificado localmente con stores simulados; no publica URLs
anónimas, no migra binarios desde Supabase y no modifica la web pública ni
producción. La verificación remota del protocolo, la reconciliación durable y
la política pública de imágenes siguen pendientes.

---

# 25. Turso como fuente operativa

Turso contiene las entidades completas necesarias para operar V1:

- empresa, configuración, usuarios, sesiones y auditoría;
- clientes, notas y actividad;
- categorías, productos, variantes, imágenes/metadatos, keywords y descuentos;
- cotizaciones, pedidos, items/snapshots, pagos y documentos;
- campañas, destinatarios y eventos comerciales;
- tasa y configuración pública.

Los datos privados no son públicos por estar en Turso. Solo el Worker/API usa
credenciales y aplica una allowlist de respuestas para el catálogo anónimo. La
web pública nunca recibe tablas administrativas completas.

No implementar `sync_outbox` para SQLite ni Turso Sync en V1. Los reintentos de
operaciones remotas usan idempotency keys y colas server-side únicamente donde
el caso de uso lo justifique.

---

# 26. Web pública

La web:

- lee catálogo publicado;
- muestra productos con `is_web_visible=true`;
- carrito;
- envío a WhatsApp;
- captura opcional de cotización desde el carrito mediante
  `POST /api/v1/catalog/quote-checkouts`;
- tasa pública;
- analíticas actuales.

Destino aprobado: aplicación independiente en `Alegark/CatalogoPubliex`, servida
mediante Cloudflare Workers Static Assets y su Worker/API público en el mismo
origen. Este origen es distinto al administrativo y no está protegido por
Cloudflare Access. Staging usa `publiex-web-staging` en la cuenta personal y
producción usa `publiex-web-production` en la cuenta empresarial, con dominio
`https://www.publiexmaracaibo.com` aunque inicialmente permanezca dentro de
límites gratuitos.

Baseline técnica actual a preservar durante la migración:

- React + Vite + TypeScript + Tailwind;
- TanStack Query y cliente API tipado;
- Express 5 + Drizzle/PostgreSQL como fuente legacy a adaptar, no runtime final;
- rutas `/`, `/producto/:slug` y `/admin`;
- carrito y moneda persistidos en `localStorage`;
- selector de variantes, ofertas, métodos de pago, banners, imágenes, tasa y estado de disponibilidad;
- tipografía `Plus Jakarta Sans` y color primario `#240095`.

El panel `/admin` se retira progresivamente solo después de que el nuevo
administrativo online cubra sus funciones y el cutover tenga rollback.

No contiene el panel principal de administración final.

La ruta `/catalog` que existe temporalmente en
`App_Administracion_Publiex/apps/admin-ui` es una superficie de compatibilidad y
smoke local/staging. Antes del cutover, su UI y comportamiento público se
extraen o adaptan a `CatalogoPubliex`; la producción administrativa no publica
esa ruta y la web pública no incluye el shell administrativo.

El despliegue se realiza en este orden: administrativo staging, web pública
staging, R2 con lote pequeño, Workers empresariales en hostnames temporales,
smoke y restauración, dominio administrativo y finalmente dominio público. La
web/Supabase vigentes se conservan como rollback durante el período aprobado.
El plan completo y los rollbacks independientes están en
`docs/decisions/0011-separated-public-admin-deployments.md`.

No exponer credenciales directas de Turso o R2 en navegador. Usar Worker/API y,
si se aprueba, URLs firmadas limitadas para cargas.

## PUB-A1 — Lectura pública controlada del catálogo (local)

El Worker puede exponer una superficie anónima de solo lectura para que la web
pública consuma el catálogo sin acceder directamente a Turso:

- `GET /api/v1/catalog/categories` devuelve únicamente categorías activas;
- `GET /api/v1/catalog/products` devuelve productos activos y
  `is_web_visible=true`, con búsqueda opcional por nombre/slug/keywords,
  filtro por categoría y paginación limitada;
- `GET /api/v1/catalog/products/:slug` devuelve el detalle publicado, variantes
  y ofertas activas y metadatos de medios activos/listos;
- `GET /api/v1/catalog/exchange-rate` devuelve la tasa vigente en unidades
  menores de VES/BsF por USD, sin fuente ni identificadores internos.

Las respuestas usan una allowlist estricta: no incluyen revisiones, auditoría,
claves R2, keywords, campos de administración, credenciales ni datos privados.
Los parámetros desconocidos, repetidos o fuera de límite producen un error de
validación; los slugs inexistentes producen 404 y la ausencia de Turso produce
503. La ruta pública no usa Cloudflare Access, pero el Worker sigue siendo el
único que consulta Turso. Las URLs de imágenes se mantienen en `null` hasta
integrar una política de entrega R2 controlada.

Este corte está verificado solo en local con SQLite en memoria para pruebas. No
conecta la web pública actual, no crea recursos R2, no despliega a staging o
producción y no cambia el contrato de carrito o de cutover.

## PUB-A4 — Banners públicos desde metadatos administrables (local)

La superficie pública puede leer los banners activos que administra el panel
privado sin exponer datos internos ni depender todavía de R2:

- `GET /api/v1/catalog/banners` no acepta parámetros de consulta y devuelve como
  máximo 50 banners activos y no eliminados, ordenados por `position` e `id`;
- un banner genérico se publica sin producto; uno vinculado solo se publica si
  el producto está activo, visible en la web y pertenece a una categoría activa;
- la allowlist contiene `id`, `title`, `subtitle`, `product_slug`,
  `product_name`, `link_url`, `position` e `image_url`;
- `product_id`, `media_id`, claves/URLs R2, revisiones, auditoría y cualquier
  campo de administración quedan fuera de la respuesta;
- `link_url` solo admite rutas relativas seguras o HTTPS; `image_url` permanece
  en `null` hasta que exista una política de entrega R2 controlada.

En `/catalog`, los banners válidos sustituyen el carrusel de promoción y sus
CTA llevan al detalle del producto o a un enlace seguro. Si la ruta no está
disponible, falla o no devuelve banners, la UI conserva el carrusel de marca y
portadas públicas anterior para mantener compatibilidad con Workers antiguos.
El endpoint sigue siendo anónimo y de solo lectura; el Worker continúa siendo
el único componente que consulta Turso.

Este corte está verificado solo en local con datos sintéticos. No crea buckets,
bindings, URLs firmadas ni objetos R2, no conecta la web pública actual, no
despliega y no cambia el cutover.

---

# 27. Imágenes, banners y documentos en R2

No almacenar imágenes como Base64/BLOB en Turso. Base64 aumenta el tamaño y
perjudica consultas, backups y entrega. Puede usarse temporalmente durante una
transferencia, pero debe decodificarse antes de persistir.

Modelo preferido en Turso:

- `id`, `entity_type`, `entity_id`;
- `r2_object_key` y URL derivada/controlada;
- `position` y `is_cover`;
- `mime_type`, ancho, alto y `size_bytes`;
- `checksum_sha256`;
- `created_at`, `updated_at`, `deleted_at` cuando corresponda;
- URL legacy para trazabilidad durante la migración.

Claves propuestas para imágenes y banners:

```text
products/{product_id}/{image_id}.webp
banners/{banner_id}/{image_id}.webp
```

La clave `documents/...` queda únicamente como referencia de compatibilidad
para filas históricas de `document_files`; el generador PDF bajo demanda no
crea nuevas claves ni binarios de documentos en R2.

Reordenar o cambiar portada modifica metadatos. Eliminar debe ser auditable y
coordinar DB/objeto sin referencias rotas. La carga valida formato, MIME,
tamaño, dimensiones y checksum. Para reemplazo, retirada o borrado lógico, la
transacción de Turso marca la media anterior como `pending_delete`; después del
commit el Worker intenta `R2.delete`. Un fallo pasa a `delete_failed` y puede
reintentarse con la misma clave de idempotencia. Sin binding R2 la marca queda
pendiente para una reconciliación posterior; no se borran objetos desde el
navegador.

El administrativo entrega imágenes privadas únicamente mediante
`GET /api/v1/products/{product_id}/media/{media_id}/content` o
`GET /api/v1/web/banners/{banner_id}/media/{media_id}/content`. Las rutas exigen
la sesión administrativa Auth0 (o Access únicamente mientras el flag de rollback
está apagado), comprueban que la relación producto-imagen o banner-imagen siga
activa, resuelven `r2_key` en el Worker y responden con el MIME persistido,
`X-Content-Type-Options: nosniff` y caché privada corta. El
navegador nunca recibe credenciales R2 ni utiliza una URL pública del bucket.
Estas rutas privadas no definen todavía la política anónima de imágenes para la
web pública.

La exportación contiene 59 referencias (34 PNG, 18 JPG, 7 WEBP), de una a cinco por producto. Que un enlace Supabase no funcione no debe bloquear la importación de metadata; los binarios se exportarán después.

El destino aprobado es Cloudflare R2. Supabase Storage se conserva como origen y
rollback hasta copiar, verificar y aprobar el cutover.

---

# 28. Migración Supabase -> Turso/R2

## A. Inventario

Revisar:

- tablas;
- columnas;
- constraints;
- relaciones;
- storage;
- triggers/functions;
- analytics;
- APIs usadas por frontend.

## B. Export

- backup completo Supabase;
- export de esquema/datos;
- mantener rollback.

## C. Transformación

- PostgreSQL -> modelo SQLite-compatible de Turso;
- adaptar tipos/defaults/timestamps;
- validar FKs;
- usar UUID nuevos y conservar `legacy_id`;
- validar productos, variantes, imágenes, keywords y descuentos;
- conservar `measurements` como texto;
- convertir grosor cm -> mm de forma exacta;
- no convertir `Stock` en inventario ni estado;
- generar reporte de excepciones sin corregir datos silenciosamente.

## D. Turso staging

- crear migraciones remotas versionadas;
- importar primero a staging;
- ejecutar checks de integridad y FKs;
- comparar conteos y drift;
- validar datos operativos y catálogo.

## E. R2 staging

- exportar binarios del Storage actual sin alterar origen;
- copiar al bucket staging mediante proceso idempotente;
- verificar conteos, bytes y SHA-256;
- guardar claves/metadatos solo después de validar objetos.

## F. Cutover

- recrear Turso/R2 en la cuenta empresarial;
- actualizar web y Worker;
- probar carrito/WhatsApp;
- probar tasa;
- probar analíticas;
- probar autenticación y módulos privados;
- retirar panel viejo después de validar.

No eliminar Supabase antes de tener rollback validado.

---

# 29. Snapshots históricos

Cada item de cotización/pedido guarda:

- `product_id` opcional;
- nombre;
- tamaño;
- descripción;
- especificaciones relevantes;
- precio unitario aplicado;
- descuento por unidad aplicado;
- cantidad;
- total.

Cambiar el producto después no altera históricos.

Cotización/pedido debe conservar snapshot básico de cliente/documento/dirección cuando aplique.

También guardar IVA/tasa utilizados.

---

# 30. Backups y recuperación

La estrategia cubre Turso y R2. Google Drive deja de ser requisito obligatorio
y queda como destino opcional de exportaciones o copia secundaria futura.

## 30.1 Turso

- backup/export automático con frecuencia y retención aprobadas;
- export manual antes de migraciones y cutover;
- cifrado y acceso restringido;
- manifest con versión de esquema, fecha, conteos y checksum;
- prueba periódica de restauración en una base aislada.

## 30.2 R2

- manifest de objetos con key, tamaño, MIME, entidad y SHA-256;
- versionado/retención o copia secundaria según el spike;
- restauración que valide objetos antes de reactivar referencias;
- no asumir que un backup de Turso incluye binarios R2.

## 30.3 Restauración

1. declarar mantenimiento y detener escrituras;
2. crear snapshot preventivo del estado actual;
3. restaurar Turso en una base/branch aislada;
4. validar esquema, conteos, FKs y reglas monetarias;
5. validar manifest R2 y muestras descargadas;
6. cambiar configuración de forma reversible;
7. ejecutar smoke tests y auditar la operación.

---

# 31. Exportaciones

Carpeta por defecto configurable.

Al exportar, permitir elegir otra ubicación.

Tipos:

- PDF;
- XLSX;
- CSV.

Backup de DB y exportaciones de informes son cosas distintas.

---

# 32. Configuración

## Empresa

- nombre;
- RIF/documento;
- teléfonos;
- dirección;
- correo;
- logo;
- datos bancarios;
- datos de pago.

## Documentos

- secuencias;
- IVA;
- textos predeterminados;
- forma de pago;
- condiciones;
- tiempo de entrega.

## Recordatorios

- días para aviso de pedido hecho;
- días para cierre sugerido de cotización;
- definición de cliente inactivo.

## Pagos

- métodos;
- bancos;
- USDT/plataforma si aplica.

## Integraciones

- email;
- Cloudflare R2;
- Cloudflare Web Analytics;
- futuro WhatsApp API.

## Página web

- tasa;
- publicación;
- estado.

## Acceso móvil

- sesiones activas;
- dispositivos/sesiones recientes;
- cerrar o revocar sesión;
- recuperación de acceso.

## Backups

- automático;
- manual;
- restaurar;
- retención.

## Exportaciones

- carpeta por defecto.

---

# 33. Auth y roles

V1:

- un administrador propietario activo; la estructura admite empleados futuros,
  pero no se habilita su alta ni su UI en este corte;
- Auth0 Universal Login administra la identidad, contraseña, recuperación y
  cierre de sesión del administrativo;
- el Worker actúa como BFF con Authorization Code + PKCE y nunca entrega al
  navegador el `client_secret`, access tokens ni refresh tokens;
- el callback crea una sesión opaca aleatoria en cookie `HttpOnly`, `Secure` y
  `SameSite=Lax`; Turso conserva únicamente su SHA-256 y el snapshot mínimo de
  `sub`, correo y nombre en `auth_sessions`;
- la sesión vence por inactividad a las 12 horas o por límite absoluto de 7
  días; la revocación local y el logout del proveedor son explícitos;
- las rutas privadas fallan cerradas cuando falta o no valida la identidad;
- el `sub` del proveedor es la identidad estable y el correo no autoriza por sí
  solo;
- durante este corte no se habilitan roles ni empleados: las respuestas de
  sesión Auth0 llevan arreglos vacíos y el mapeo futuro podrá resolver el `sub`
  contra `admin_users` y exigir permisos internos.

V1 no crea contraseñas propias ni expone JWT en el navegador. La migración
aditiva `0033_auth_sessions.sql` guarda sesiones opacas; las tablas
`admin_users`, `roles`, `permissions`, `user_roles` y `role_permissions`
conservan la autorización futura y no se consultan para inventar roles durante
este corte. Un `sub` desconocido o una sesión revocada, vencida o con Turso
indisponible nunca obtiene autorización.

Cloudflare Access queda como rollback durante el cutover. No es la autoridad
normal cuando `AUTH0_ENABLED=true`, y el Worker no combina identidades Access y
Auth0 en la misma solicitud.

Agregar empleados, definir una matriz de permisos más granular, revocar o
restaurar usuarios desde la UI y proteger al último propietario requieren un
corte posterior con decisión de seguridad y pruebas remotas propias.

---

# 34. UX funcional obligatoria

Detalles visuales en `docs/STYLE.md`.

Reglas funcionales:

- búsqueda global;
- creación rápida;
- pocos campos obligatorios;
- paneles laterales para contexto;
- página completa cuando hace falta;
- acciones de un clic;
- edición inline segura;
- no perder formularios en progreso;
- volver al contexto después de crear cliente/producto.

---

# 35. Búsqueda global

Buscar por:

- clientes;
- teléfono;
- RIF/cédula;
- pedidos;
- cotizaciones;
- productos.

Agrupar resultados por tipo.

---

# 36. Navegación V1

- Dashboard
- Pedidos
- Cotizaciones
- Clientes
- Productos
- Pagos
- Marketing
- Página web
- Informes
- Configuración

---

# 37. Mobile responsive/light

Prioridad móvil:

- Inicio;
- pedidos;
- cotizaciones;
- clientes;
- productos/búsqueda;
- pagos;
- WhatsApp;
- documentos.

Secundario/resumido:

- informes avanzados;
- backups;
- roles;
- configuración técnica;
- diagnóstico de publicación y servicios.

No crear lógica distinta móvil vs desktop.

---

# 38. V1 obligatoria

## Plataforma
- aplicación web/PWA responsive;
- React + TypeScript;
- frontend público y frontend administrativo independientes, cada uno mediante
  Workers Static Assets en el mismo origen de su propio Worker/API;
- Workers, dominios, pipelines y telemetría separados para público y
  administrativo;
- Auth0 mediante el BFF del administrativo; Cloudflare Access solo como rollback
  durante el cutover; API pública anónima limitada a la allowlist de catálogo;
- API y controles de seguridad en Cloudflare Workers;
- Turso Cloud como única base operativa;
- Cloudflare R2 para imágenes, banners y documentos;
- migración reversible desde Supabase;
- staging reproducible y producción en una cuenta empresarial separada.

## Operación
- clientes
- cotizaciones
- pedidos
- pagos
- productos/categorías
- descuentos
- tasa
- recibos
- marketing email
- informes
- módulo Página web
- backup y restauración de Turso/R2
- exportaciones

## Web
- catálogo cliente
- sin panel principal de administración final
- catálogo leído de Turso mediante API pública controlada
- tasa servida desde la misma fuente autorizada
- analíticas visibles desde administrativo

---

# 39. Preparado para futuro — NO implementar ahora

- múltiples usuarios reales;
- permisos avanzados;
- WhatsApp Cloud/API;
- chatbot;
- agentes IA;
- pedido automático desde WhatsApp;
- delivery;
- app móvil nativa;
- automatizaciones avanzadas;
- IA para campañas;
- IA para análisis comercial;
- POS;
- inventario completo.

---

# 40. Fuera de alcance V1

No construir:

- POS;
- caja/arqueo;
- inventario de materia prima;
- producción industrial detallada;
- contabilidad;
- nómina;
- ERP;
- órdenes de compra;
- gestión completa de proveedores;
- tracking de delivery;
- app móvil nativa;
- facturación fiscal electrónica automática;
- chatbot;
- operación offline con escrituras diferidas o sincronización local.

---

# 41. Pruebas mínimas

## Unitarias

- descuentos por cantidad;
- nivel más alto;
- totales;
- descuento general;
- IVA;
- tasa;
- saldo;
- estado de pago;
- secuencias.

## Integración

- migraciones Turso/libSQL;
- rutas Worker y autorización;
- quote -> order;
- pagos;
- snapshots;
- carga, orden y eliminación de objetos R2;
- publicación del catálogo;
- email queue;
- backup/restore.

## Documentos

- PDF snapshot/golden si es viable;
- numeración;
- paginación;
- agrupación por categoría;
- imágenes referenciales.

## Plataforma web

- login, cierre y revocación de sesión;
- separación de rutas públicas y administrativas;
- CORS, CSRF, rate limiting y cabeceras seguras;
- caída de red sin confirmar escrituras inexistentes;
- aislamiento de staging y producción;
- el navegador nunca recibe tokens administrativos de Turso/R2.

## Responsive

- móvil;
- tablet;
- 1366x768;
- 1920x1080.

---

# 42. Criterios de aceptación transversales

Una feature no está terminada si:

- confirma una escritura que el servidor no persistió;
- duplica datos sin estrategia;
- altera históricos al cambiar producto/precio;
- usa floats para dinero;
- rompe móvil;
- añade pasos innecesarios;
- expone datos administrativos a web pública;
- guarda secretos plaintext;
- no maneja errores;
- no prueba su regla crítica.

---

# 43. Spikes obligatorios antes de implementación profunda

## Spike 1 — Repo actual Publiex

Revisar:

- stack;
- esquema Supabase;
- admin actual;
- generador PDF;
- storage de imágenes;
- analytics;
- tasa;
- carrito/WhatsApp.

## Spike 2 — Runtime Cloudflare

Validar:

- configuración reproducible de Workers Static Assets;
- Worker API, bindings, secretos y entornos;
- previews/staging sin contaminar producción;
- observabilidad, límites y coste;
- transferencia reproducible a la cuenta empresarial.

## Spike 3 — Turso remoto y seguridad

Validar:

- SDK de servidor compatible con Worker;
- migraciones y transacciones;
- autenticación, sesiones y revocación;
- latencia desde Venezuela y manejo de desconexión;
- límites, coste, exportación y restauración;
- acceso exclusivamente desde el Worker.

## Spike 4 — PDF

Determinar si el generador existente de `Presupuesto-00004.pdf` es reutilizable.

## Spike 5 — R2, migración y recuperación

- carga directa autorizada o carga mediada por Worker;
- keys, MIME, orden, portada y borrado seguro;
- copia Supabase Storage -> R2 con conteos, bytes y SHA-256;
- políticas públicas/privadas y dominio de entrega;
- backup y restauración coordinados con Turso.

---

# 44. Orden de implementación

El único orden vigente, sus dependencias y gates están en `ROADMAP.md`. Esta
especificación define qué debe cumplir cada módulo, no cuándo se implementa.

---

# 45. Organización de código sugerida

Decisión V1: mantener repositorios coordinados durante la migración y no tocar la
web actual hasta que el reemplazo esté montado, validado y aprobado.

```text
App_Administracion_Publiex/
  /apps/admin-ui          # frontend React/PWA
  /apps/api-worker        # API y seguridad Cloudflare, si el spike confirma esta separación
  /packages/domain        # reglas puras reutilizables
  /packages/api-contract  # contratos validados y versionados
  /packages/ui            # componentes visuales

CatalogoPubliex/
  /artifacts/catalogo
  /artifacts/api-server
  /lib
```

La coordinación se realiza mediante contratos públicos versionados y una fase de
cutover reversible. La estructura definitiva de deployment se registra en una ADR
después del spike; no reutilizar automáticamente los crates Rust del scaffold.

Evitar dependencias circulares.

---

# 46. Referencias

Incorporado al repositorio:

- `Exportacion_Datos/export-productos-publiex-2026-08-10.xlsx`;
- `docs/data/PRODUCT_CATALOG_MODEL.md`;
- `docs/references/Presupuesto-00004.pdf`;
- `docs/references/brand/` y capturas del shell;
- `docs/spikes/current-publiex-audit.md`;
- `docs/spikes/current-supabase-inventory.md`.

Referencias externas vigentes:

- `https://www.publiexmaracaibo.com/`;
- `https://github.com/Alegark/CatalogoPubliex`.

Pendiente: plantilla final del recibo y archivos físicos de imágenes legacy.

Actualizar esta lista únicamente cuando cambie la disponibilidad real del repo.

---

# 47. Decisiones que NO deben reinterpretarse

- Aplicación web/PWA 100 % en línea.
- Turso Cloud como única base operativa V1.
- Cloudflare Worker como única puerta a datos administrativos y secretos.
- Cloudflare R2 para archivos; nunca Base64/BLOB permanente en Turso.
- Página pública sin panel principal de administración final.
- Productos administrados desde Publiex Administrativo.
- Acceso móvil y escritorio mediante la misma aplicación responsive autenticada.
- Staging personal separado de producción empresarial.
- Supabase y la web actual permanecen intactos como rollback hasta el cutover aprobado.
- Pendiente no es alerta.
- Estados de pedido simples.
- Corte solicitado es flag opcional.
- Pago separado de producción.
- Descuentos de cantidad = USD fijos por unidad.
- Solo nivel más alto.
- No porcentajes en descuentos automáticos por cantidad.
- Producto puede existir internamente y no estar en web.
- Admin V1 puede modificar pedido incluso entregado.
- Cotización opcional.
- Vista previa antes de exportar cuando corresponda.
- Backup y restauración verificables de Turso y R2.
- No inventario.
- No POS.
- No ERP.

---

# 48. TODOs legítimos

- plantilla final del recibo;
- política exacta de buckets, acceso público/privado y dominio R2;
- mecanismo PDF exacto tras revisar código existente;
- proveedor/configuración final de email;
- detalles exactos de eventos/agregaciones de analíticas actuales;
- resolver excepciones de precio/variante del XLSX;
- defaults de activo/visibilidad web para importación;
- archivos físicos faltantes y correspondencia de imágenes legacy;
- retención, exportación y restauración exactas de Turso/R2;
- nombre, dominio, miembros y permisos de la cuenta Cloudflare empresarial;

# 49. Metodología de agentes

El protocolo de lectura, planificación, skills, delegación y verificación vive
exclusivamente en `AGENTS.md`. Mantenerlo fuera de la especificación evita que
un cambio de modelo o herramienta altere los requisitos del producto.
