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
