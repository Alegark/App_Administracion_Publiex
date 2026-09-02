# ADR-0008 — Contrato proveedor-neutral de correo

**Estado:** aceptada para los subcortes locales MKT-A4a, MKT-A4b, MKT-A4c y el
despacho controlado MKT-A4d; el smoke online sigue separado
**Fecha:** 2026-08-28

## Contexto

Marketing ya conserva borradores y snapshots de destinatarios, pero todavía no
existe una frontera tipada para correo. Agregar un proveedor, una cola o un
campo de consentimiento sin acordar privacidad, retención y reintentos podría
activar envíos prematuros o hacer irreversible una decisión de negocio.

## Decisión

El Worker define contratos internos, sin exportarlos al navegador ni
implementarlos contra servicios externos:

- `EmailProvider` recibe un mensaje normalizado y devuelve aceptación o rechazo
  temporal/permanente;
- `EmailConsent` distingue `unknown`, `subscribed` y `unsubscribed`, sin asumir
  que los clientes existentes tienen consentimiento;
- `EmailOutboxRecord` usa los estados `queued`, `sending`, `sent` y `error`, con
  un máximo de tres intentos totales; el segundo intento espera 5 minutos y el
  tercero 30 minutos;
- validadores estrictos rechazan claves extra, correos inválidos, fechas no ISO,
  contadores negativos y mensajes fuera de límites.

La implementación local de MKT-A4b crea tablas aditivas en Turso, persiste el
consentimiento y el outbox, y usa únicamente un adaptador determinista de
prueba. No carga secretos, no hace solicitudes de red ni habilita envíos reales.

MKT-A4c añade una superficie privada para consultar y actualizar el
consentimiento de clientes y una acción de preparación de campaña. La acción
solo revalida los snapshots y crea entradas elegibles en el outbox local;
`unknown` y `unsubscribed` quedan fuera. La UI muestra el estado por destinatario
y deja explícito que preparar no equivale a enviar. Las respuestas públicas no
incluyen `updated_by` ni otros campos internos.

## Consecuencias

- El siguiente corte puede implementar persistencia sin duplicar la frontera del
  proveedor en React.
- El estado `unknown` evita inferir consentimiento a partir de un correo
  existente.
- Solo `subscribed` puede entrar al outbox; `unknown` y `unsubscribed` se
  excluyen al encolar y se vuelven a comprobar justo antes del envío.
- Los eventos de entrega se conservan durante 90 días y luego se purgan por su
  fecha de expiración.
- El adaptador `test` acepta de forma determinista y conserva los mensajes solo
  en memoria de la prueba, lo que permite verificar el flujo sin red.
- Los consumidores futuros deben mapear errores del proveedor a `temporary` o
  `permanent` sin guardar el mensaje completo si contiene PII.

## Alcance local cerrado

Para MKT-A4b/MKT-A4c se adoptan `subscribed` como único consentimiento
enviable, retención de 90 días, tres intentos con esperas de 5/30 minutos y
`adapter=test`. La migración `0024_email_outbox.sql`, los repositorios, las
rutas privadas, el cliente y la UI son exclusivamente locales y no autorizan
envío remoto.

## Decisiones pendientes para online

Antes de activar correo en staging o producción se deben completar los gates
operativos descritos en `docs/decisions/0016-marketing-gmail-dispatch.md`:

- smoke autenticado de staging, rotación de secretos y rollback;
- proveedor real, binding y secretos del Worker antes de conectar la preparación
  local a un envío;
- endpoint/UI para enviar campañas, recuperar filas atascadas en `sending` y
  mostrar resultados;
- recuperación de filas atascadas en `sending`, límites operativos y rate limit;
- métricas de respuesta/compra y reglas de atribución sin PII innecesaria;
- smoke controlado en staging y rollback antes de cualquier envío real.

El adaptador Gmail ya está implementado localmente; sus credenciales reales,
staging, producción y la web pública siguen fuera de este ADR y requieren los
gates operativos de ADR-0016.
