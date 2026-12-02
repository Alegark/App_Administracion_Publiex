# Cotizaciones reales desde el carrito — alcance confirmado

> Sustituido para ejecución el 2026-09-11 por los planes
> [COT-A1 — Identificación comercial](2026-09-11-cot-a1-identificacion-comercial.md)
> y [COT-A2 — Carrito a cotización](2026-09-11-cot-a2-carrito-cotizacion.md),
> en ese orden. Este archivo conserva únicamente el antecedente de la conversación.
> Luna max realiza toda la ejecución, incluida verificación, documentación de
> resultados y cierre Git. Google Contacts está fuera de ambos cortes.

## Revisión del dueño que sustituye la propuesta inicial

Esta sección gobierna el plan. El contenido posterior queda como evaluación histórica en lo que contradiga estas decisiones; no debe ejecutarse la alternativa de borrador separado ni la integración de contactos.

- Al pulsar **Llevar a WhatsApp**, crear directamente una cotización real numerada, con estado `open`/Pendiente, productos, variantes, cantidades, importes y snapshots. No crear una entidad intermedia ni exigir otro paso para formalizar una segunda cotización.
- La cotización puede no tener cliente ni contacto. Mostrar **Sin cliente asignado** como etiqueta, sin crear fichas ficticias ni guardar ese texto como nombre de persona.
- Desde la misma cotización, permitir seleccionar un cliente existente, crear uno conservando los productos, o continuar sin cliente registrado. Si se aportan datos puntuales, conservarlos como snapshot sin obligar a crear ficha CRM.
- Permitir editar, cerrar/cancelar como no concretada (`closed`) o convertir en pedido (`converted`). La falta de cliente no bloquea por sí sola la conversión. El pedido sin cliente registrado ya está contemplado por SPECS; hay que verificar el recorrido completo desde cotización.
- Que el visitante no envíe finalmente el mensaje es aceptable. La cotización queda pendiente y el dueño puede cerrarla manualmente; conservar histórico, sin cancelación ni purga automática.
- Mantener los estados existentes. Origen Web y ausencia de cliente son atributos, no un estado `draft`. Contar estas entradas como cotizaciones pendientes, nunca como ventas ni mensajes confirmados.
- Aplazar Google Contacts y toda importación/sincronización de agenda. Primero se estudiará depuración de nombres y clasificación; no es dependencia ni parte de este corte.
- La prioridad solicitada es cotizaciones desde clics de WhatsApp. Al cerrar el corte técnico, reflejarla en ROADMAP sin dar por resuelto su gate Auth0 pendiente ni autorizar despliegues.

### Impacto técnico de la decisión

SPECS actualmente exige contacto identificable para cotizaciones y `quote-repository.ts` exige nombre y teléfono o correo. Cambiar esa regla en dominio, contrato, esquema si corresponde y consumidores; ocultar un campo en React no basta. Revisar editor, detalle, listados, PDF, informes, dashboard y conversión a pedido para admitir contacto ausente sin imprimir `null` ni inventar nombres.

Reutilizar la entidad, secuencia y lógica monetaria de cotizaciones. Guardar cabecera, líneas, número e idempotencia atómicamente. Asignar cliente después actualiza la misma cotización y revisión, sin renumerar. La conversión también debe ser idempotente sin cliente.

La captura pública requiere cerrar el mecanismo autenticado entre Workers y permisos mínimos: no exponer CRUD privado ni permitir al visitante asignar cliente, estado, precios arbitrarios o identidad administrativa. Límites antiabuso son necesarios porque cada creación consume almacenamiento y secuencia real.

### Plan de ejecución ajustado

1. Cerrar contrato técnico: nulabilidad, identidad de auditoría web, permisos/comunicación entre Workers, límites antiabuso, ciclo de idempotencia y comportamiento si no se puede guardar. Alinear SPECS y ADR 0011; actualizar prioridad en ROADMAP.
2. Adaptar cotizaciones existentes para crear, editar, cerrar y convertir sin cliente. Revisar `quote-repository.ts`, `order-repository.ts`, contratos, migraciones y consumidores React/PDF/informes afectados. No añadir un repositorio de borradores.
3. Conectar el carrito público con la creación limitada: persistir antes de abrir WhatsApp y añadir la referencia al mensaje. Mantener la misma clave ante reintentos y reutilizar el resultado confirmado para reabrir WhatsApp; carrito modificado inicia otra operación. No deduplicar carritos iguales de personas distintas.
4. Verificar recarga, cliente existente, alta rápida, sin cliente, cierre, conversión única, precisión monetaria, respuesta perdida después de commit, concurrencia, precio manipulado y productos ocultos. Probar navegador móvil/escritorio y ejecutar los checks de ambos repositorios.
5. Documentar resultados y cerrar Git según los gates del proyecto. Staging y producción conservan aprobaciones independientes.

### Rollback ajustado y pendientes

Desactivar captura pública y conservar las cotizaciones creadas. No restaurar una versión que falle con clientes nulos: verificar compatibilidad de rollback antes de activar. Las cotizaciones cerradas permanecen en histórico; la antigua propuesta de retención/purga de borradores no aplica.

El alcance funcional anterior está decidido y no debe volver a consultarse. Quedan por cerrar los detalles técnicos de comunicación/permisos, límites de abuso, duración de idempotencia y fallback ante error de persistencia antes de implementar. No se modificó código ni se autorizaron recursos externos.

---

## Evaluación inicial conservada como antecedente

**Estado:** evaluación y plan propuesto; no autoriza implementación ni operaciones remotas.
**Objetivo:** recibir automáticamente los productos del carrito en el administrativo y facilitar la identificación del cliente mediante una agenda sincronizada con Google.
**Arquitectura:** conservar los dos frontends y Workers separados; Turso como fuente operativa. Captura pública limitada de solicitudes y gestión privada de cotizaciones/contactos.
**Tecnología:** TypeScript, React, Workers, Turso y Google People API por HTTPS/OAuth.
**Fuentes normativas:** `SPECS.md` §§3–4, 9, 11, 20, analítica y snapshots; `docs/STYLE.md` sobre edición contextual; ADR 0011 y 0020; estado y prioridad exclusivamente en `ROADMAP.md`.
**Ejecución futura:** una sola identidad Luna max según AGENTS.md, sin subagentes. Este documento contiene decisiones pendientes: no es todavía un contrato listo para implementar.

## 1. Evidencia inspeccionada

- El checkout local de `CatalogoPubliex`, en `artifacts/catalogo/src/components/CartDrawer.tsx`, registra `whatsapp_checkout`, construye el mensaje y abre WhatsApp. No persiste una cotización. Es evidencia de código local, no de producción.
- `apps/api-worker/src/quote-repository.ts` exige nombre y teléfono o correo, resuelve clientes existentes, calcula importes y conserva snapshots. Los estados actuales son `open`, `converted` y `closed`.
- `SPECS.md` exige contacto identificable para cotizar; la importación masiva de contactos está diferida y exige preview, normalización, deduplicación y confirmación.
- ADR 0011 describe la superficie pública como solo lectura. El código público ya contiene un POST de analítica; esa discrepancia documental debe reconciliarse explícitamente antes de añadir escritura comercial. Analítica no equivale a autorización para crear cotizaciones anónimas.
- Hay adaptador Gmail con `gmail.send`; no concede acceso a contactos. No reutilizar sus permisos ni asumir que corresponde a la cuenta de la agenda.
- ROADMAP mantiene un gate Auth0 pendiente como siguiente corte. Este plan no lo reemplaza ni afirma que esté terminado.
- Se consultaron README, modelo de catálogo y auditorías históricas. La mención histórica Supabase → SQLite no gobierna esta propuesta: rige Turso online.

## 2. Flujo propuesto para el carrito

1. La persona selecciona productos y pulsa **Llevar a WhatsApp**.
2. El navegador envía al Worker público identificadores, variantes, cantidades y opciones admitidas, con una clave de idempotencia por intento lógico.
3. El servidor verifica productos publicados, variantes y cantidades; calcula precios, descuentos e IVA desde datos autorizados. Nunca acepta como definitivos los totales del navegador. Cero sigue siendo Gratis; precio ausente no se convierte en cero.
4. Persiste una solicitud/borrador web con sus líneas y snapshots y devuelve una referencia opaca. Solo entonces se presenta/abre WhatsApp con el resumen confirmado y esa referencia.
5. En **Cotizaciones → Por completar**, el dueño encuentra el borrador, busca o crea al cliente y completa los detalles restantes. Al confirmar, se crea una cotización formal mediante las reglas existentes, vinculada al borrador en una operación idempotente.
6. El flujo Cotización → Pedido permanece disponible como ahora.

La solicitud existe aunque el visitante finalmente no envíe el mensaje. Debe mostrarse como recibida desde la web, nunca como mensaje recibido, venta ni pedido confirmado. Un enlace manual no aporta al sitio el teléfono del remitente. La referencia une el chat con el borrador; no es una credencial para consultar datos privados.

**Recomendación:** entidad de borrador separada y visible dentro del módulo Cotizaciones; sin número fiscal/comercial definitivo hasta completar contacto. Evita inventar clientes y modificar todos los consumidores de los estados de cotización.

**Alternativas:** exigir nombre/teléfono en el carrito permite crear una cotización formal inmediatamente, pero agrega fricción; introducir un estado `draft` directamente en cotizaciones exige revisar restricciones, métricas, PDFs, listados y conversión. El dueño debe escoger antes de cerrar esquema.

### Integridad, fallos y seguridad

- Una solicitud y sus líneas se guardan atómicamente. Misma clave y mismo contenido devuelve la misma referencia; misma clave con otro contenido se rechaza. Cambiar el carrito inicia una nueva operación. Doble clic, concurrencia y respuesta perdida no duplican.
- No deduplicar globalmente por contenido: dos personas pueden comprar lo mismo.
- Conservar carrito y clave tras error; permitir reintento. Si no se confirmó persistencia, no afirmar que se creó cotización. Propuesta inicial: bloquear la continuación hasta guardar; un fallback de WhatsApp sin captura requiere decisión explícita.
- Evitar que el await bloquee la apertura móvil: navegación compatible desde la misma pestaña o enlace explícito disponible tras guardar. Probar ambos entornos con navegador.
- Si cambió el precio o desapareció una variante, mostrar la diferencia y exigir revisión antes de continuar; conservar snapshot recibido y revisar explícitamente cualquier recálculo al formalizar.
- Exponer únicamente alta pública limitada; jamás búsqueda pública de clientes, listado de solicitudes ni acceso a cotizaciones privadas. Validación estricta, límites de payload/líneas/cantidades y controles server-side de abuso; CORS no sustituye protección contra bots.
- Proponer acceso de escritura mínimo y aislado para la recepción. Si Turso no permite la restricción requerida con las credenciales disponibles, cerrar una vía interna autenticada entre Workers antes de implementar. No entregar a la superficie pública privilegios privados amplios por comodidad.
- Mantener idempotencia comercial separada de analítica. El fallo de telemetría no debe impedir guardar; un clic no cuenta como compra.
- Definir retención de borradores abandonados y de claves de reintento, auditoría sin payloads sensibles y límites de crecimiento antes de activar públicamente.

## 3. Agenda de Google

**Dirección inicial propuesta:** Google Contacts → agenda del administrativo, sin escribir de vuelta en Google.

Los contactos pueden guardarse exclusivamente en WhatsApp. Solo estarán disponibles mediante People API cuando también existan en Google Contacts. Primero debe comprobarse con un contacto ficticio el recorrido teléfono/WhatsApp → cuenta Google seleccionada → lectura por API. Tener un Gmail en el teléfono no garantiza ese recorrido.

- Conexión OAuth exclusiva para contactos con `contacts.readonly`, autorizada por un administrador. Tokens solo en servidor y separados por entorno; controlar state, callback, revocación y reconexión. Revisar el estado de publicación/consentimiento de la aplicación OAuth antes de programar tareas.
- Primera lectura paginada con campos mínimos de nombre, teléfonos, correo e identidad del recurso. Mostrar preview de nuevos, coincidentes, inválidos y conflictos antes de importar al CRM.
- Guardar identidad de cuenta + `resourceName`, vínculo opcional a cliente, versión/origen y ejecución de sincronización. Conservar teléfonos múltiples en agenda; elegir explícitamente el teléfono canónico E.164 al crear cliente.
- Buscar coincidencias por teléfono normalizado; nombres parecidos no autorizan una fusión. Si hay varios candidatos, teléfono compartido, país ambiguo o datos insuficientes, solicitar resolución manual.
- La agenda puede refrescarse automáticamente. Crear clientes, fusionarlos o sobrescribir campos existentes requiere la política aprobada: recomendación inicial, confirmación de importación y conflictos; no crear fichas CRM por cada contacto indiscriminadamente.
- No asumir que un contacto de Google utiliza WhatsApp ni que autoriza marketing. Preservar la declaración `whatsapp_available` y el consentimiento por separado.
- Borrado en Google marca el vínculo como eliminado en origen; no borra clientes, cotizaciones, notas ni historial comercial. Una modificación manual del CRM no se sobrescribe silenciosamente.
- Botón **Actualizar contactos**, última sincronización correcta, progreso, resultados y error accionable. No confundir fecha de intento con fecha de éxito.
- Tras validar sincronización manual, activar opcionalmente dos ejecuciones diarias; propuesta 08:00/20:00 America/Caracas, a confirmar. El botón consulta lo que ya llegó a Google; no fuerza al teléfono a subir contactos.
- Sincronización incremental mediante `syncToken`; al expirar, ejecutar lectura completa. Paginación completa antes de promover el cursor; evitar aplicar bajas por una lectura incompleta. Exclusión mutua entre ejecución manual/programada, reintentos acotados ante 429/5xx y reconexión ante autorización revocada.

## 4. Cortes y archivos previstos

Los archivos nuevos son propuestas; el número de cada migración se asigna al iniciar su rama desde main. No modificar código hasta aprobar contrato, límites y alternativas.

| Corte | Entrega verificable | Superficie prevista |
| --- | --- | --- |
| A. Cerrar decisiones | Flujo, permisos, retención, datos y orden aprobados | SPECS, ROADMAP y nueva ADR que amplíe explícitamente 0011; STYLE solo si cambia una regla visual |
| B. Carrito → borrador → cotización | Captura persistida, referencia y formalización con cliente, extremo a extremo local | Público: `CartDrawer.tsx`, `lib/commerce.ts`, `worker/src/index.ts`, nuevo contrato/repositorio de solicitudes. Administrativo: nuevo repositorio de solicitudes, `src/index.ts`, `quote-repository.ts`, `QuotesPage.tsx`, `QuoteEditorPage.tsx`; contrato compartido y migración aditiva |
| C. Agenda manual | OAuth, lectura, preview, importación confirmada y enlace con cliente | Nuevo `google-contacts-provider.ts`, repositorio de agenda/sync, rutas privadas, contrato, migración aditiva y panel en Clientes; reutilizar normalización de `packages/api-contract/src/customer-phone.ts` |
| D. Refresco programado | Actualización incremental manual/programada sin duplicados ni sobrescrituras | Coordinador de sincronización y handler programado del Worker; configuración por entorno; panel de estado |
| E. Activación | Smokes independientes por SHA y entorno | Evidencias de staging, configuración OAuth y exposición pública con aprobaciones externas separadas |

Cada corte técnico: implementar → verificar localmente → revisar código y UI por navegador → corregir con el mismo implementador → comprobar → actualizar evidencia y ROADMAP. Ejecutar `pnpm check` del administrativo y los checks definidos por el repositorio público cuando cambie; revisión responsive de escritorio y móvil. Cierre Git conforme ADR 0013 únicamente para cortes aprobados.

### Casos de aceptación obligatorios

- Carrito: variantes, cantidades, Gratis, precio ausente, descuentos, IVA y moneda; precio manipulado; producto no publicado; respuesta perdida después de commit; doble clic; dos clientes con carrito idéntico; cambio de carrito; caída de base; bloqueo de popup.
- Administrativo: persistencia tras recarga; completar con cliente existente o alta rápida sin perder líneas; conflicto entre operadores; formalización única; snapshots y conversión a pedido sin regresión; borradores fuera de métricas de ventas/cotizaciones formales.
- Contactos: varias páginas; teléfono local/internacional; contactos sin teléfono o con varios; duplicados; actualización manual concurrente; baja remota; token expirado; 429/5xx; revocación OAuth; fallo a mitad de paginación sin cursor adelantado ni borrado masivo.
- Privacidad: visitante sin acceso a agenda/cotizaciones; permiso privado obligatorio para importar/configurar; ninguna credencial o dato privado en respuesta pública, logs o fixtures.
- Remoto: usar solo cuenta/contactos ficticios y entornos separados, con autorización específica; no inferir producción desde pruebas locales.

## 5. Rollback y límites

Desactivar por entorno captura pública y sincronización programada; restaurar frontend/Worker anterior compatible. Migraciones aditivas: conservar solicitudes, vínculos y auditoría, sin borrado automático ni reversión destructiva. Revocar la conexión Google no elimina clientes. Verificar que el carrito manual anterior siga disponible al desactivar captura y que cotizaciones previas continúen funcionando.

No se implementa API de WhatsApp, lectura de chats, envío automático, sincronización bidireccional, reservas de inventario ni generación automática de pedidos. No se cambia Supabase, DNS, secretos o producción en este trabajo documental.

## 6. TODO/DECISION del dueño

1. Borrador web sin cliente recomendado, o pedir identificación antes de abrir WhatsApp y crear cotización formal directamente.
2. Cuenta Google de empresa, teléfono/plataforma y confirmación de que los contactos se guardan allí; todos los contactos o subconjunto comercial.
3. Agenda actualizada con importación confirmada recomendada, o nuevas fichas automáticas bajo reglas adicionales aprobadas.
4. Horarios, retención y tratamiento de solicitudes abandonadas; comportamiento si no se puede guardar antes de WhatsApp.
5. Orden respecto al gate vigente de ROADMAP. No comenzar estos cortes desplazándolo implícitamente.

## Fuentes externas verificadas

- [People API: connections.list](https://developers.google.com/people/api/rest/v1/people.connections/list): lectura de contactos, paginación, permiso readonly, bajas e incremental; tokens de sincronización expiran a los siete días.
- [OAuth para aplicaciones web](https://developers.google.com/identity/protocols/oauth2/web-server): autorización y acceso offline desde servidor.
- [Vigencia de tokens OAuth](https://developers.google.com/identity/protocols/oauth2): en aplicaciones externas en Testing los refresh tokens normalmente expiran a los siete días para estos permisos; distinto del syncToken.
- [Contactos propios de WhatsApp](https://engineering.fb.com/2024/10/22/security/ipls-privacy-preserving-storage-for-your-whatsapp-contacts/): se pueden guardar exclusivamente allí o sincronizar con el teléfono.
- [Contactos del dispositivo hacia Google](https://support.google.com/phoneapp/answer/9423168): la copia/sincronización depende de la configuración de la cuenta y dispositivo.
