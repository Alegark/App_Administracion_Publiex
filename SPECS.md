# SPECS.md — Publiex Administrativo

> **Estado:** Baseline técnica/funcional V1 online  
> **Fecha:** 2026-08-13  
> **Propósito:** Fuente principal de verdad para planificación e implementación con múltiples modelos/agentes.  
> **Orquestador previsto:** GPT-5.6 Sol. Otros modelos pueden implementar componentes aislados.  
> **Documento visual complementario:** `STYLE.md`.
> **Referencia metodológica opcional para agentes:** `https://github.com/addyosmani/agent-skills` (ver sección 49).

---

## 0. Contrato para modelos y agentes

1. Este archivo define comportamiento, arquitectura, datos, alcance y reglas de negocio.
2. `STYLE.md` define UX/UI, responsive y presentación visual.
3. No ampliar alcance silenciosamente.
4. Si falta una decisión, usar `TODO/DECISION` en vez de inventarla.
5. No convertir el proyecto en POS, ERP, sistema contable ni sistema de inventario.
6. Priorizar siempre: rapidez, pocos clics, integridad de datos, seguridad web, responsive, mantenibilidad y recuperación ante fallos.
7. El dueño trabaja prácticamente solo; el software debe reducir trabajo administrativo.
8. No añadir formularios, estados o pasos por “completitud empresarial”.
9. Dinero, descuentos, numeración y snapshots históricos son reglas críticas.
10. Antes de tocar el sitio público existente, auditar el repositorio actual de Publiex.

### Prioridad documental

1. `SPECS.md`
2. `STYLE.md`
3. Código actual de Publiex, como referencia para migración/reutilización
4. Plantillas PDF existentes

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
- El administrativo y el catálogo comparten contratos, identidad y datos autorizados.
- El panel `/admin` antiguo se retira solo después del cutover aprobado.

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
- Cada entorno tiene Worker, proyecto, Turso y bucket R2 independientes.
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

## 7.4 No borrar históricos

Usar estado/archivo cuando existan relaciones:

- producto activo/inactivo;
- cotización cerrada;
- pedido conservado;
- pagos conservados;
- auditoría de correcciones.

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
- whatsapp_phone;
- email;
- address;
- city;
- created_at;
- updated_at.

La creación rápida debe pedir lo mínimo.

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

### Venta/pedido sin cliente registrado

Permitido.

`customer_id` puede ser null. Si hay datos puntuales, guardar snapshot de contacto sin obligar a crear ficha CRM.

Cotización sí debe tener al menos un contacto/datos identificables.

---

# 10. Productos y catálogo

## 10.1 Administración

Toda administración de productos/categorías pasa al administrativo local.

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

El código actual confirma variantes, especificaciones, precios gratuitos, descuentos fijos por unidad, categorías, keywords, imágenes y disponibilidad. Todavía deben confirmarse policies/functions de Supabase, defaults de publicación, uso exacto de keywords y storage.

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

No eliminar cotizaciones cerradas del histórico.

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

---

# 17. Numeración

Secuencias separadas por tipo de documento.

Formato esperado con ceros a la izquierda, ej. `00004`.

Si último = `00008`, siguiente = `00009`.

Persistente entre reinicios.

No usar ID primario como número de documento.

Configurable desde Configuración con advertencia y sin permitir duplicados.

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

No integrar WhatsApp API.

Funciones:

- abrir chat del cliente;
- prellenar texto cuando sea posible;
- facilitar envío manual de presupuesto/recibo.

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
- tasa pública;
- analíticas actuales.

Destino aprobado: Cloudflare. La interfaz se sirve desde Pages o Workers Static
Assets y la API desde Worker. Staging puede usar el nivel gratuito en la cuenta
personal; producción pertenece a la cuenta empresarial aunque inicialmente se
mantenga dentro de límites gratuitos.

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

No exponer credenciales directas de Turso o R2 en navegador. Usar Worker/API y,
si se aprueba, URLs firmadas limitadas para cargas.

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

Claves propuestas:

```text
products/{product_id}/{image_id}.webp
banners/{banner_id}/{image_id}.webp
documents/{document_type}/{document_id}/{file_id}.pdf
```

Reordenar o cambiar portada modifica metadatos. Eliminar debe ser auditable y
coordinar DB/objeto sin referencias rotas. La carga valida formato, MIME,
tamaño, dimensiones y checksum.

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

- un administrador;
- login web contra una ruta protegida del Worker;
- password con hash fuerte;
- cookie de sesión `HttpOnly`, `Secure` y `SameSite` apropiado;
- expiración, rotación y revocación de sesión;
- protección CSRF y limitación de intentos de acceso;
- cerrar sesión;
- recuperación de acceso mediante procedimiento administrativo seguro.

Preparar tablas de usuarios/roles/permisos, pero no editor complejo V1.

En futuro los roles podrán limitar modificaciones históricas.

---

# 34. UX funcional obligatoria

Detalles visuales en `STYLE.md`.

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
- frontend mediante Workers Static Assets en el mismo origen del Worker/API;
- API y controles de seguridad en Cloudflare Worker;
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

# 44. Orden de implementación sugerido

1. Cerrar inventario y decisiones de arquitectura.
2. Spike Cloudflare + Turso + R2 + seguridad.
3. Preparar staging reproducible con datos ficticios.
4. Definir contratos de dominio, API y esquema Turso.
5. Implementar autenticación y shell web responsive.
6. Migrar catálogo y medios a staging con validación.
7. Clientes/productos básicos.
8. Cotizaciones + PDF.
9. Pedidos + pagos.
10. Página web, tasa y publicación.
11. Informes, analíticas y marketing/email.
12. Backups y restauración Turso/R2.
13. Ensayo integral de migración y rollback.
14. Recrear producción en la cuenta empresarial y ejecutar cutover aprobado.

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

# 46. Referencias a incorporar

Pendiente:

- esquema Supabase;
- screenshots del admin actual;
- `Presupuesto-00004.pdf`;
- plantilla final de recibo;
- assets/logos oficiales.

Incorporado:

- `Exportacion_Datos/export-productos-publiex-2026-08-10.xlsx`;
- `docs/data/PRODUCT_CATALOG_MODEL.md`;
- `https://www.publiexmaracaibo.com/`;
- `https://github.com/Alegark/CatalogoPubliex`;
- `docs/spikes/current-publiex-audit.md`.

Cuando el repo esté disponible, actualizar este documento solo si revela decisiones existentes que deban preservarse y no contradigan requisitos explícitos.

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
- proveedor/mecanismo definitivo de autenticación y recuperación;
- Workers Static Assets como runtime aprobado;
- retención, exportación y restauración exactas de Turso/R2;
- nombre, dominio, miembros y permisos de la cuenta Cloudflare empresarial;
- ejecutar setup/build/test del nuevo corte cuando sea autorizado.

# 49. Referencia de metodología para agentes — addyosmani/agent-skills

Repositorio de referencia:

```text
https://github.com/addyosmani/agent-skills
```

> Nota: el enlace originalmente compartido `addyosmani/agent-skillsmira` no corresponde al repositorio real. La referencia válida es `addyosmani/agent-skills`.

## Rol dentro de Publiex

Este repositorio **NO define la arquitectura técnica de Publiex** y no sustituye este `SPECS.md`.

Se utiliza como referencia de **metodología de trabajo para agentes de programación**, especialmente cuando GPT-5.6 Sol orqueste trabajo delegado a otros modelos.

Las decisiones técnicas y de negocio de `SPECS.md` siempre tienen prioridad.

## Principios adoptados

### 1. Spec antes de implementación

Para features, cambios arquitectónicos o tareas de tamaño significativo:

```text
SPECIFY -> PLAN -> TASKS -> IMPLEMENT
```

No comenzar a modificar código si los requisitos relevantes no están claros.

Antes de implementar:
- consultar la sección relevante de `SPECS.md`;
- consultar `STYLE.md` si hay UI;
- inspeccionar el código existente relacionado;
- identificar supuestos o decisiones faltantes.

Si existe una ambigüedad que puede cambiar comportamiento, datos o arquitectura:
- no inventarla;
- registrarla como `TODO/DECISION`;
- resolverla antes de una implementación irreversible.

---

### 2. Planificación por dependencias

Antes de dividir trabajo:
- identificar dependencias;
- identificar contratos compartidos;
- identificar qué puede ejecutarse en paralelo;
- identificar qué debe ser secuencial.

Ordenar tareas por dependencia técnica, no solo por importancia visual.

---

### 3. Preferir vertical slices

Evitar planes del tipo:

```text
crear toda la DB
-> crear toda la API
-> crear todo el frontend
-> conectar al final
```

Preferir slices verificables de extremo a extremo.

Ejemplo:

```text
Cliente:
schema/migration
-> repository/service
-> API
-> UI
-> tests
-> verificación
```

Después continuar con el siguiente flujo.

Puede existir trabajo fundacional compartido cuando sea necesario, pero cada fase debe llegar pronto a una funcionalidad ejecutable y verificable.

---

### 4. Tareas pequeñas y verificables

Cada tarea delegada a un modelo debe contener:

```markdown
## Task: [nombre]

### Objetivo
[qué logra]

### Contexto requerido
- secciones de SPECS.md
- secciones de STYLE.md si aplica
- archivos fuente relevantes

### Acceptance Criteria
- [ ] condición verificable
- [ ] condición verificable

### Verification
- [ ] test
- [ ] typecheck/build
- [ ] comprobación manual si aplica

### Dependencias
[...]

### Archivos probables
[...]
```

Evitar tareas demasiado amplias como:
- “crear el módulo de clientes completo”;
- “hacer todo el frontend”;
- “refactorizar toda la arquitectura”.

---

### 5. Context engineering selectivo

No cargar todo el proyecto a cada subagente.

Para cada tarea, proporcionar principalmente:

1. reglas persistentes del proyecto;
2. sección relevante de `SPECS.md`;
3. sección relevante de `STYLE.md`, si aplica;
4. archivos fuente que va a modificar;
5. tests relacionados;
6. un ejemplo existente del patrón que debe seguir;
7. errores/resultados concretos durante iteración.

Evitar context flooding.

El orquestador debe entregar a cada modelo el **mínimo contexto suficiente y correcto**.

---

### 6. Inspeccionar antes de crear

Antes de generar una solución nueva:

- buscar un patrón similar en el código;
- comprobar si ya existe utilidad/componente/service;
- revisar tests relacionados;
- reutilizar contratos existentes cuando corresponda.

No duplicar componentes, utilidades o patrones porque el subagente no recibió suficiente contexto.

---

### 7. Checkpoints frecuentes

Después de un pequeño grupo de tareas:

- tests relevantes;
- build;
- typecheck;
- lint;
- smoke test del flujo;
- revisar que no se haya ampliado alcance;
- revisar `SPECS.md`/`STYLE.md` si surgió una decisión nueva.

No acumular decenas de cambios antes de verificar integración.

---

### 8. Riesgo temprano

Los spikes/riesgos definidos en este documento deben resolverse temprano.

Especialmente:
- migración Supabase -> Turso/R2;
- runtime, entornos y seguridad Cloudflare;
- generación de PDF;
- autenticación y recuperación;
- estrategia, transferencia y restauración de imágenes;
- cutover reproducible entre cuentas Cloudflare.

Una incertidumbre de arquitectura debe comprobarse antes de construir muchas features encima.

---

## Uso con múltiples modelos

GPT-5.6 Sol actúa como orquestador principal previsto.

Cuando delegue:

1. divide el trabajo en una unidad pequeña;
2. adjunta solo el contexto relevante;
3. señala explícitamente los archivos permitidos/probables;
4. incluye acceptance criteria;
5. exige verificación;
6. revisa el diff/resultado;
7. integra solo cuando respeta `SPECS.md` y `STYLE.md`.

Un modelo delegado **no obtiene autoridad para cambiar arquitectura o alcance** únicamente porque encuentre una alternativa técnicamente válida.

---

## Qué NO adoptar automáticamente del repositorio externo

No copiar de forma automática:
- stack de ejemplo;
- estructura de carpetas;
- comandos;
- herramientas;
- límites exactos de tamaño de tarea;
- convenciones específicas de otros proyectos.

Adoptar el principio, no necesariamente sus números o ejemplos literales.

Este proyecto debe adaptar la metodología a su código real.

---

## Prioridad

En caso de conflicto:

```text
Requisito explícito del dueño
    >
SPECS.md
    >
STYLE.md para UX/UI
    >
arquitectura/patrones ya aprobados del repo Publiex
    >
agent-skills como referencia metodológica
```
