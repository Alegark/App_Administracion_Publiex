# COT-A3 — guard comercial local

- Fecha: 2026-09-14 (America/Caracas).
- Estado: implementación y gates locales aprobados; staging pendiente de la
  migración y del deploy autorizado.
- Ramas: `codex/cot-a3-duplicate-guard` en ambos repositorios.

## Diseño verificado

`0038_public_quote_duplicate_guards.sql` guarda únicamente el hash de la
cookie técnica y la huella canónica del carrito, con una ventana de diez
minutos, referencia/result JSON allowlisted, índice de vencimiento y clave
primaria compuesta. El RPC administrativo acepta de forma opcional el
contexto `{ visitorHash }`, por lo que el Worker administrativo puede
desplegarse antes que el público.

El Worker público crea una cookie aleatoria first-party con
`Secure; HttpOnly; SameSite=Lax; Path=/` y nunca envía su valor al RPC. El
administrativo calcula la huella después de validar producto, variante,
cantidad, factura y total USD; la moneda de visualización queda fuera. La
reclamación, creación, secuencia, cuota y finalización se ejecutan en la misma
transacción. El replay comercial devuelve la misma referencia con `200`, sin
consumir secuencia/cuota, y el storefront continúa abriendo WhatsApp.

## Evidencia local

- Intake administrativo: 13 tests pasan, incluyendo replay técnico, claves
  distintas con el mismo navegador/carrito, otro dispositivo, cambios de
  producto/cantidad/factura/total, concurrencia serializada, expiración y
  limpieza de guardas.
- Worker público: 9 tests pasan, incluyendo cookie segura, hash de 64
  caracteres sin cookie/PII en el contexto ni en la respuesta allowlisted, y
  rollback del flag a una cotización por clic.
- Typecheck administrativo, Worker público y storefront pasan.
- No se han aplicado migraciones remotas ni se ha desplegado staging en este
  documento. El gate siguiente es aplicar `0038` en Turso staging, desplegar
  admin, comprobar health/RPC y desplegar público con el flag activo; rollback
  es apagar el flag y redeployar el Worker público sin borrar datos.
