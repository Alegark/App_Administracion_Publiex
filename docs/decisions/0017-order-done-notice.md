# ADR-0017 — Aviso transaccional al marcar un pedido como hecho

**Estado:** pendiente de decisión del dueño
**Fecha:** 2026-09-02

## Contexto

SPECS #19 exige una confirmación explícita al pasar un pedido a `Hecho`:
`Enviar ahora` o `Ahora no`. ORD-R1 ya implementa esa confirmación en el
listado y el detalle. `Ahora no` guarda el estado sin correo y `Enviar ahora`
permanece bloqueado; no existe todavía un contrato aprobado para preparar el
aviso transaccional.

## Decisiones requeridas

Antes de implementar ORD-R2 el dueño debe confirmar:

1. Si el aviso usará el `email_outbox` existente de correo o una vía separada.
2. El asunto y el cuerpo mínimos, incluidos los marcadores permitidos (por
   ejemplo, número de pedido y nombre del cliente).
3. El destinatario: solo `contact_email_snapshot` válido del pedido, o una
   regla distinta.
4. El remitente lógico: la dirección configurada por `GMAIL_SENDER_ADDRESS` o
   una identidad distinta.
5. Si el aviso es transaccional y puede prepararse sin consentimiento de
   marketing, o si requiere `subscribed` como los envíos de campañas.

## Propuesta para aprobar o modificar

- Reutilizar `email_outbox` y su política de idempotencia, reintentos y estados.
- `Ahora no` solo persiste `done`.
- `Enviar ahora` persiste `done` y encola un único trabajo `queued`; la UI
  informa “aviso preparado/pendiente de envío”, nunca “enviado”.
- Revalidar correo válido y la regla de consentimiento decidida antes de
  encolar; si no es elegible, marcar `done` y explicar que no se preparó aviso.
- Mantener `EMAIL_DELIVERY_ENABLED=false` hasta un smoke controlado aprobado.

## Límites y rollback

Este documento no crea tablas, no cambia contratos, no carga secretos y no
autoriza llamadas a Gmail. La implementación quedará bloqueada hasta la
respuesta del dueño; después podrá revertirse sin migración si solo reutiliza
el outbox existente.
