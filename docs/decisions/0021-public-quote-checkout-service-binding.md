# ADR-0021 — Captura pública de cotizaciones por Service Binding

- Estado: aceptada para implementación local; activación de entorno pendiente
- Fecha: 2026-09-11
- Relacionado con: `docs/decisions/0011-separated-public-admin-deployments.md`,
  `docs/decisions/0013-git-delivery-workflow.md`, COT-A1 y COT-A2

## Contexto

El carrito público ya prepara un resumen para WhatsApp, pero ese clic no debe
ser el único registro de una oportunidad comercial. Se necesita conservar una
cotización abierta, numerada y calculada por el servidor aunque la persona no
termine enviando el mensaje. La web pública es anónima y el administrativo
contiene el dominio privado, la secuencia y Turso; una ruta HTTP privada
anónima o credenciales compartidas romperían esa separación.

## Decisión

El Worker público recibe únicamente el contrato versionado
`POST /api/v1/catalog/quote-checkouts` y llama al named entrypoint
`PublicQuoteIntake.createFromCart` del Worker administrativo mediante Service
Binding RPC. El binding no crea una URL pública, no comparte cookies Auth0 y no
convierte el payload del navegador en datos confiables. El entrypoint vuelve a
validar la solicitud, resuelve solo productos publicados y activos, calcula
descuentos/IVA/tasa con el dominio existente y persiste dentro de la misma
transacción la cotización, sus líneas, el evento, la auditoría, la secuencia y
el resultado mínimo de idempotencia. `web_available_quantity` igual a `0` o
`null` representa `Por encargo`: la línea sigue siendo cotizable y el intake no
la confunde con un producto inexistente ni reserva inventario.

La cotización usa `source = web`, `created_by = system:public-web`, estado
`open` y `customer_id = null`. El administrativo muestra el origen, conserva
las cuatro opciones de identidad comercial de COT-A1 y reutiliza cierre y
conversión. No se agrega un estado `draft` ni una segunda entidad para la
pre-cotización.

El contrato v1 solo admite versión, líneas por IDs, cantidad, factura, moneda
visible y `expectedTotalMinor` en centésimos USD. El último campo detecta
cambios y nunca fija precio. `Idempotency-Key` es UUID v4 y se usa en el scope
`public-quote-checkout:v1`; las líneas se ordenan y combinan antes de calcular
el hash. El consumidor genera una clave nueva para cada clic humano completado
y solo la conserva durante el intento técnico en curso. Un replay devuelve el
snapshot público original sin consultar ni exponer la cotización privada
actualizada.

La respuesta pública está allowlisted y no contiene cliente, usuario,
revisiones, snapshots, auditoría, correo, teléfono ni notas. No existe GET por
referencia. El proxy rechaza campos extra, limita el cuerpo a 16 KiB, acepta
1–50 líneas y 1–1000 unidades por línea, y devuelve 400/409/422/429/503 según
contrato. El rate limiter queda detrás de una interfaz; una implementación
distribuida y su recurso son un gate de entorno separado. Sin binding o
limiter, la captura responde 503.

`PUBLIC_QUOTE_CAPTURE_ENABLED=false` queda en la configuración versionada. El
flujo manual de WhatsApp continúa vigente hasta que se autoricen y comprueben
migración, binding, limiter, flags y smoke con datos ficticios del entorno.

## Alternativas descartadas

- Exponer una ruta anónima del Worker administrativo: ampliaría la superficie
  privada y repetiría autenticación, validación y rate limiting.
- Entregar credenciales Turso al Worker público: rompería el límite de confianza
  y permitiría acceso a tablas privadas.
- Crear la cotización en el navegador o confiar en sus precios: permitiría
  manipular dinero, descuentos, IVA y snapshots.
- Generar un pedido directamente: el clic solo registra una oportunidad y la
  conversión sigue siendo una decisión del dueño.

## Verificación y activación

La implementación local prueba contrato estricto, producto oculto o variante
ajena, producto por encargo con cantidad cero, precio cambiado sin secuencia,
replay después de una edición, conflicto de clave, límites, degradación 503,
flag apagado, conservación del carrito ante errores, clave nueva por clic y
revisión responsive. Los tests usan SQLite efímera, binding falso y limiter
falso.
Wrangler solo valida el bundle local; no crea el binding ni realiza migraciones
remotas. La activación requiere un gate posterior con recursos separados por
entorno y aprobación operativa independiente.

## Rollback

Apagar `PUBLIC_QUOTE_CAPTURE_ENABLED` devuelve el checkout manual y conserva
las cotizaciones ya creadas. No se borran cotizaciones ni registros de
idempotencia. El backend mantiene compatibilidad con cotizaciones sin cliente;
un fallo del consumidor público no obliga a revertir esa capacidad.

## Addendum COT-A3 — guard comercial por navegador y huella de carrito

Aceptado el 2026-09-14 para reducir duplicados comerciales sin bloquear la
salida a WhatsApp. Cuando `PUBLIC_QUOTE_DUPLICATE_GUARD_ENABLED` está activo,
el Worker público genera una cookie aleatoria first-party con
`Secure; HttpOnly; SameSite=Lax; Path=/` y envía al entrypoint únicamente su
hash SHA-256. No se persisten cookie, IP, User-Agent, PII ni fingerprint de
hardware. La huella canónica se calcula en el administrativo después de
resolver y validar el carrito: IDs de producto y variante, cantidades,
`needsInvoice` y total USD validado; la moneda mostrada queda fuera.

`public_quote_duplicate_guards` usa la pareja de hashes como clave primaria,
con una ventana de diez minutos, resultado público allowlisted y limpieza
acotada de filas vencidas. La reclamación, creación de cotización, secuencia,
cuota diaria y finalización de la guarda ocurren en una única transacción
Turso. Una guarda vigente devuelve la misma referencia como replay y el
Worker público abre WhatsApp con normalidad; no consume secuencia ni cuota.
Otra cookie, una huella distinta o el vencimiento de la ventana permite una
nueva cotización. El tercer argumento RPC de contexto es opcional para que el
administrativo pueda desplegarse antes que el público.

El flag apagado conserva el comportamiento anterior de una cotización por
clic y no borra datos existentes. El rate limit distribuido de 5/60 s y la
cuota autoritativa de 100 por día UTC permanecen independientes. El rollback de
staging es apagar el flag y redeployar el Worker público compatible; no se
eliminan guardas ni cotizaciones.

## Addendum COT-A4 — cuota por dispositivo y Turnstile progresivo

Aprobado para el corte COT-A4 el 2026-09-14. La migración
`0039_public_quote_device_daily_usage.sql` añade un contador transaccional por
hash pseudónimo de cookie y fecha UTC. Las primeras tres cotizaciones nuevas
del dispositivo pasan sin desafío; las cotizaciones cuatro a diez requieren
que el Worker público valide server-side un token Turnstile por intento. La
décima es la última creación permitida y la undécima devuelve
`PUBLIC_QUOTE_DEVICE_DAILY_LIMITED` sin insertar cotización, secuencia ni
cuota global. Los replays técnicos y duplicados COT-A3 se resuelven antes del
contador y no lo consumen.

La cookie sigue siendo aleatoria, `Secure`, `HttpOnly`, `SameSite=Lax` y
`Path=/`. Turso solo guarda el hash pseudónimo, fecha, contador y expiración;
no se guardan IP, User-Agent, PII ni huellas de hardware. El contexto RPC separa
`visitorHash` para la guarda comercial de `deviceHash` y
`challengeVerified` para la cuota, de forma que los tres flags puedan apagarse
de manera independiente. El token Turnstile solo llega al endpoint oficial de
`siteverify`; nunca se persiste ni cruza el Service Binding. Si la validación,
el widget o el servicio fallan, el catálogo abre WhatsApp con el resumen
genérico y no escribe en el administrativo. El mismo fallback se usa al
alcanzar la cuota por dispositivo.

Los guards y contadores tienen expiración y limpieza limitada; las cotizaciones
comerciales permanecen. Los flags son
`PUBLIC_QUOTE_DUPLICATE_GUARD_ENABLED`,
`PUBLIC_QUOTE_DEVICE_DAILY_QUOTA_ENABLED` y
`PUBLIC_QUOTE_TURNSTILE_PROGRESSIVE_ENABLED`. Apagarlos y redeployar conserva
las tablas y cotizaciones y permite rollback sin borrar datos. Staging debe
configurar únicamente la sitekey pública y el secret Turnstile de su hostname;
producción, Vercel, DNS, Supabase y datos reales quedan fuera del corte.
