# COT-A2 — Clic de WhatsApp crea una cotización real

## Encargo y dependencias

Luna max ejecuta todo, incluidos código, pruebas, navegador, documentación y Git, sin subagentes. Ejecutar después de integrar COT-A1. Leer ese plan, AGENTS de ambos repositorios, ROADMAP vigente, SPECS de catálogo/dinero/cotizaciones y ADR 0011/0020/0013. El plan de 2026-09-10 queda como antecedente, no fuente de tareas.

Repositorios: administrativo en `C:/Programacion/Proyectos/App_Administracion_Publiex`; público en `C:/Programacion/Proyectos/CatalogoPubliex`. Mantener ramas cortas `codex/cot-a2-carrito-cotizacion` por repo y entregas separadas. Si la rama base pública indicada por su AGENTS difiere de main, resolver el preflight explícitamente sin mezclar legado. No modificar el /catalog transitorio administrativo como sustituto del frontend público.

## Resultado funcional

Llevar a WhatsApp guarda una cotización open numerada sin cliente, con origen web y productos calculados por servidor. Después abre WhatsApp con referencia y resumen. Aunque no se envíe el mensaje, queda pendiente; el dueño puede asignar cliente, crear uno, poner contacto temporal, dejarla sin cliente, cerrar o convertir. No necesita formalizar una segunda entidad.

## Propuesta técnica concreta para aprobación del corte

La API pública recibe POST `/api/v1/catalog/quote-checkouts`. El Worker público llama por Service Binding a un named entrypoint del Worker administrativo, `PublicQuoteIntake`, con un único método `createFromCart`. La lógica privada valida catálogo y crea cotización usando dominio/transacciones existentes. No agregar una excepción anónima al router HTTP privado ni compartir cookies Auth0. Binding por entorno, misma cuenta para ambos Workers de cada entorno; no cruzar staging/producción.

Esta es una propuesta de arquitectura nueva, no una autorización externa ya concedida. Luna presenta este plan antes de implementarlo y registra la aprobación/ADR que amplía 0011. Se pueden preparar código/configuración y simulación local con esa aprobación; crear bindings desplegados, rate limits externos, secretos o recursos y activar tráfico requiere autorización separada. Si la topología real impide el binding, detener esa parte y presentar alternativa concreta; no sustituirlo silenciosamente por credenciales privadas en el Worker público.

Fuente oficial consultada: [Service bindings RPC](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/rpc/). Permiten llamar un entrypoint por binding sin URL pública. El método sigue validando todos sus argumentos: el binding no transforma datos del navegador en datos confiables.

## Contrato propuesto v1

Request JSON estricto: `version: 1`, `items: [{ productId, variantId: string|null, quantity: integer }]`, `needsInvoice: boolean`, `displayCurrency: USD|VES`, `expectedTotalMinor: integer`. Header Idempotency-Key UUID v4. Los tipos concretos de ID respetan los contratos públicos vigentes; traducir IDs legacy al dominio mediante la adaptación existente, sin emparejar por nombre.

expectedTotalMinor representa el total USD en centésimos mostrado, aun cuando displayCurrency sea VES; sirve para detectar cambio, nunca para fijar precio. No aceptar nombre, cliente, teléfono, descuentos manuales, IVA arbitrario, estado, actor, documento, precios por línea ni snapshots privados. Validar publicación y pertenencia variante/producto en el servidor; aplicar descuentos e IVA canónicos y tasa vigente. Auditar diferencias entre lib/commerce público y calculateQuote antes de declarar paridad.

Respuesta allowlisted: `version`, `reference` (número visible de cotización), `currency: USD`, `totalMinor`, `displayCurrency`, tasa usada si aplica y líneas públicas confirmadas para armar el texto, más `replayed`. Nunca retornar customer_id, usuario, revisión privada, correo, teléfono, notas o respuesta completa de Quote. No crear GET público por referencia.

201 primera creación; 200 replay; 400 contrato inválido; 409 clave reutilizada con distinto contenido o precio cambiado (códigos diferentes); 422 producto/variante no disponibles; 429 límite con Retry-After; 503 desactivado/base/binding no disponibles. Usar envelope de errores existente. PRICE_CHANGED no crea cotización: mostrar resumen actualizado y pedir revisión; nuevo intento con total aceptado. Variante retirada requiere corregir carrito.

## Idempotencia y persistencia

- Normalizar orden y combinación de líneas iguales antes de hash. Scope dedicado `public-quote-checkout:v1`; key aleatoria, sin PII. La clave no es autorización para lectura privada.
- Buscar replay antes de recalcular precios: mismo intento devuelve snapshot original aunque cambie catálogo o el administrador edite la cotización luego. Persistir resultado público mínimo, no reconstruir desde Quote actualizado.
- Cabecera, secuencia, items, evento y resultado idempotente en la misma transacción. No anidar withIdempotency sobre otro repositorio que abra transacción: extraer una operación interna reutilizable con el ejecutor transaccional.
- Reutilizar la clave ante timeout/error/recarga. Guardar en estado persistente del carrito solo clave, huella y resultado público; ninguna sesión/contacto privado. Conservar resultado para volver a abrir WhatsApp sin cotización nueva.
- Cambiar carrito/opciones inicia otro intento. Para un nuevo pedido idéntico después del éxito, ofrecer acción explícita Nueva cotización. No generar una cotización por cada reintento del mismo botón.
- No expirar registros de idempotencia en este corte ni borrar cotizaciones: evitar replays tardíos que dupliquen. Eliminar políticas genéricas de purga de ese scope si existen; futura retención requiere decisión aparte.
- Procedencia persistida `admin|web` con backfill admin y actor de sistema específico compatible con auditoría; no suplantar un usuario real. Mostrar origen web sin agregar estado draft. Ningún evento de clic cuenta como venta.

## Protección y degradación propuestas

Límites iniciales configurables: JSON máximo 16 KiB; 1–50 líneas; cantidad entera 1–1000 por línea; no cantidades fraccionarias. Estas cotas públicas no redefinen capacidad de edición privada. Rechazar campos desconocidos. No usar CORS como control antiabuso.

Propuesta de rate limit público distribuido: 5 intentos/minuto por IP y 100 creaciones/día por entorno como fusible inicial, con conteo de creación en transacción; replay no consume cupo diario. No confiar en Map por isolate como protección efectiva. IP se usa únicamente para limiter, sin guardarla en cotización/auditoría. Antes de activación, aprobar límites y binding del limiter según recursos reales; pruebas locales usan adaptador falso. Si infraestructura falta, captura remota sigue apagada, nunca sin protección.

Flag `PUBLIC_QUOTE_CAPTURE_ENABLED=false` por defecto. Desactivado conserva el checkout manual previo; UI no afirma que guarda cotización. Activado: esperar persistencia antes de WhatsApp, mantener carrito y reintento ante fallo, no continuar silenciosamente sin guardar. El botón es explícito al mostrar error.

Tras éxito, navegar a WhatsApp en la misma pestaña para evitar popup bloqueado por await; conservar carrito/resultado para volver. Ofrecer enlace Abrir WhatsApp nuevamente. No vaciar carrito automáticamente. Tomar número de empresa de la configuración vigente, no introducir uno nuevo ni cambiarlo como parte del corte.

## Archivos y secuencia de trabajo

- Administrativo: nueva migración de origen/cupo si procede; `quote-repository.ts`, tests, `idempotency.ts` solo si es necesario reutilizar transacción sin alterar otros scopes; nuevo `public-quote-intake.ts` y tests, export en `src/index.ts`; contrato/validador dedicado en `packages/api-contract/src`; origen en QuotesPage/QuoteDetailPage y APIs tipadas.
- Público: `worker/src/index.ts`, nuevo contrato y adaptador de intake con tests, `worker/wrangler.jsonc` configuración local/por entorno; `artifacts/catalogo/src/components/CartDrawer.tsx`, `contexts/CartContext.tsx`, `lib/commerce.ts` y nuevo cliente de checkout/tests. Inspeccionar nombres exactos en el árbol antes de editar. No importar repositorios privados al bundle público.
- Mantener contrato versionado equivalente entre repos, con los mismos fixtures válidos/inválidos y prueba de conformidad; no crear dependencia de filesystem entre checkouts.
- [ ] Aprobar arquitectura y límites; actualizar SPECS/ADR y plan de compatibilidad. Pruebas de intake sin endpoint HTTP público privado.
- [ ] Implementar creación server-side y replay con repositorio real en base efímera; probar rollback atómico y concurrencia.
- [ ] Implementar proxy público estricto, límites, errores y flag; probar métodos/rutas privadas inaccesibles.
- [ ] Integrar botón, estado, manejo de precio cambiado y mensaje por respuesta confirmada; idempotencia sobre recarga y carrito modificado.
- [ ] Mostrar procedencia y comprobar cuatro opciones sobre cotización recibida, cierre y conversión.
- [ ] Revisar ambos diffs, probar navegador, corregir, ejecutar pipelines y documentar. Entregar proveedor antes del consumidor; mantener flag apagado hasta gate remoto aprobado.

## Matriz de aceptación

1. Clic con dos variantes y descuentos crea exactamente una cotización, con dinero correcto, sin contacto y origen web; WhatsApp contiene referencia.
2. No enviar el mensaje: cotización permanece. Cierre manual la conserva; conversión no duplica pedido.
3. Doble clic/concurrencia/timeout después de commit/recarga: una cotización y un número. Dos visitantes con carrito igual: dos cotizaciones.
4. Cambio de precio: 409 y cero escrituras; tras aceptar, importe canónico. Precio 0 es Gratis; falta de precio no se convierte en Gratis.
5. Producto oculto, variante ajena, quantity negativa/fraccionaria, payload extra, cliente/actor inyectado: rechazados sin consumir secuencia.
6. Fallo después de cabecera o líneas revierte todo, incluida secuencia/cupo/idempotencia. Replay posterior a edición privada no filtra ni reescribe datos.
7. Límite por IP/cupo diario devuelve 429; replay no crea ni consume cupo de creación; entorno aislado.
8. Binding/base caídos: 503 seguro, carrito preservado. Captura apagada: checkout manual previo sin falsa promesa.
9. Navegador en 1280×720 y 393×852: carrito, carga, error/reintento, cambio de precio, navegación WhatsApp, regreso y reapertura, sin overflow ni pérdida de foco.
10. API/bundle público no expone agenda ni autenticación/datos privados; GET por referencia no existe. Analytics no bloquea ni sustituye la creación.

## Gates y cierre

Luna ejecuta `pnpm check` en cada repositorio afectado (el público incluye check:boundary). Añadir tests focales de transacción, contrato y UI; no usar un build como aprobación visual. No declarar binding remoto probado por mocks/local Wrangler.

Documentar SHA por repo, migraciones, flags, pruebas, navegador y pendiente remoto en docs/verification y ROADMAP. Commit/push/PR/checks/merge por repo bajo ADR 0013 y autorización del corte, sin forzar conflictos ni incluir cambios ajenos. Todo lo ejecuta Luna.

## Activación y rollback

Activación remota es gate separado: confirmar COT-A1 desplegado compatible, autenticación pendiente resuelta según ROADMAP, migración ensayada, binding/limiter de staging autorizados, flags y cuota aprobados; smoke con productos ficticios. Producción exige aprobación propia. No tocar Supabase/DNS/secretos para adelantar este plan.

Rollback: apagar captura, recuperar checkout manual y conservar todas las cotizaciones. Mantener backend COT-A1 compatible con nulos; no restaurar versión que rechace esos datos. Fallo del nuevo consumidor no obliga a revertir backend compatible. No borrar cotizaciones de prueba reales fuera del procedimiento de fixtures autorizado.

Fuera de alcance: Google Contacts, depuración de agenda, WhatsApp API/webhooks/envío automático, pagos, reservas de stock, orden automática, cambios de diseño general o cutover de producción.
