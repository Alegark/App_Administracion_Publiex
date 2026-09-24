# COT-A4 — cuota antiabuso local

- Fecha: 2026-09-14 (America/Caracas).
- Estado: implementación y gates locales aprobados; staging pendiente de
  credenciales Turso y de la configuración Turnstile autorizada.
- Ramas: `codex/cot-a4-antiabuse` en ambos repositorios.

## Diseño verificado

La migración `0039_public_quote_device_daily_usage.sql` guarda por día UTC
únicamente el hash pseudónimo de la cookie técnica, el contador, la fecha de
negocio y una expiración. La reserva usa `INSERT ... ON CONFLICT ... WHERE`
dentro de la transacción de creación; el contador no puede superar diez y una
reserva rechazada revierte junto con la secuencia, la cuota global y cualquier
guarda COT-A3. Los guards y contadores vencidos se limpian en lotes pequeños.

El Worker público valida Turnstile exclusivamente contra
`https://challenges.cloudflare.com/turnstile/v0/siteverify`. Solo envía al
entrypoint el hash pseudónimo y `challengeVerified`; el token y cualquier
secreto quedan fuera del RPC y de Turso. `visitorHash` se usa solo cuando está
activa la deduplicación comercial y `deviceHash` solo para la cuota, por lo que
los flags son independientes. El endpoint de configuración expone solamente
la sitekey pública activa para el hostname actual.

Las tres primeras cotizaciones nuevas pasan sin reto. Las cotizaciones cuatro
a diez requieren verificación; un token inválido, expirado, un widget no
disponible o el undécimo intento no escribe en el admin y el storefront abre
WhatsApp con el resumen genérico. Un replay técnico o duplicado COT-A3 devuelve
la referencia previa sin consumir cuota. El CTA permanece `Enviar pedido al
WhatsApp` y el mensaje confirmado usa `Pedido #<referencia>`.

El listado administrativo deriva `Web · Pendiente de revisión` para una
cotización abierta de origen web sin cliente/contacto y ofrece el filtro
`Web pendientes`. No se añadió un estado de dominio; cerrar, convertir o
asignar cliente elimina la condición derivada.

## Evidencia local

- Intake administrativo: 19 pruebas pasan, incluyendo umbral 3/10, token
  lógico verificado, rechazo 11, replay sin consumo, separación de flags y
  concurrencia de doce solicitudes con exactamente diez filas.
- Worker público: 26 pruebas pasan, incluyendo validación server-side de
  Turnstile, hostname, token no enviado al RPC, rechazo inválido sin llamada al
  admin, cookie segura con cuota independiente, respuesta 428, límite 429,
  endpoint de sitekey y allowlist de éxito intacta.
- Storefront: 21 pruebas pasan; el helper conserva la allowlist, transporta el
  token solo como cabecera pública y no expone lenguaje interno en el copy.
- Admin UI: 5 pruebas focales pasan para badge/filtro y estados existentes.
- Typechecks de contrato, API Worker, Worker público, storefront y admin UI
  pasan; Prettier no reporta archivos pendientes.

## Gate remoto pendiente

La orden de migración es aplicar primero `0038_public_quote_duplicate_guards.sql`
y después `0039_public_quote_device_daily_usage.sql` en
`publiex-admin-staging-v2`, verificar drift, desplegar el SHA admin y health/RPC,
configurar la sitekey pública y el secret Turnstile solo en staging, activar
los tres flags durante el smoke, desplegar el Worker público y comprobar 201,
replay 200, desafío 428/creación posterior, 429 por dispositivo, source web en
Admin y revisión visual desktop/393×852. El rollback apaga los flags y
redeploya una versión compatible; no elimina tablas ni cotizaciones.

En este entorno `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN` no están presentes y
el CLI `turso` no está instalado. No se intentó migración, configuración de
secretos ni deploy remoto; tampoco se tocó Vercel, producción, DNS, Supabase o
datos reales.
