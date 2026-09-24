# Verificación — hardening de seguridad del Worker

- Fecha: 2026-09-24
- Alcance: cambios locales en `apps/api-worker`, `packages/api-contract` y
  documentación; no hubo despliegues, migraciones remotas, cambios de
  `wrangler`/bindings/secretos ni escrituras en Cloudflare, Turso, R2, Access,
  Supabase o Vercel.

## Cambios

1. **Analytics público — importe confiable.**
   `POST /api/v1/catalog/analytics/events` recalcula `amount_usd_minor` en el
   servidor para `product_view` (siempre `0`) y `add_to_cart` (precio Turso ×
   cantidad − descuento por cantidad). El contrato de entrada se conserva: el
   cliente puede seguir enviando el monto; se ignora cuando hay precio de
   catálogo. Para `whatsapp_checkout` sin líneas en el payload se mantiene el
   monto del cliente con un tope por artículo (`$100_000` minor units) hasta
   una decisión de instrumentación con líneas valoradas.
2. **Access JWT fail-closed por `kid`.** Si el `kid` falta o no coincide con
   ninguna clave JWKS, se rechaza la identidad; ya no hay fallback a `jwks[0]`.
3. **Google Contacts OAuth + PKCE S256.** El `code_verifier` viaja en la cookie
   HttpOnly existente (`state.verifier`) sin columna ni migración nueva; el
   authorize envía `code_challenge`/`S256` y el token exchange exige el
   verificador.
4. **Upload multipart acotado.** Se valida `Content-Length` cuando existe
   (413 si excede) y, si falta cuerpo, 411; además se lee el stream con tope
   antes de `formData()` para que omitir el header no evite el límite.
5. **Pagos — idempotencia obligatoria.** `CreatePaymentRequest.idempotency_key`
   es obligatorio en el contrato y en `PaymentRepository.create`; la ruta HTTP
   ya exigía `Idempotency-Key` (la UI lo envía).

## TODO/DECISION

- **Rate limit del intake de analytics público.** El guard de cotizaciones
  públicas usa tablas Turso (`public_quote_duplicate_guards` / cuotas de
  dispositivo) y SPECS reserva un binding de rate limit distribuido con gate
  separado. Reutilizarlo o crear tablas/bindings nuevos queda fuera de este
  corte; documentar e implementar en un gate de seguridad con recurso remoto.
- **`whatsapp_checkout` con líneas valoradas.** Sin ítems en el payload no se
  puede recalcular el total desde Turso; el tope por artículo es mitigación
  temporal.
- **Rate limit en mutaciones admin** y **permisos Auth0 por ruta** (SPECS §33):
  pendientes fuera de alcance; no se reabren aquí.

## Verificación

- Pruebas focales: Access `kid` desconocido, PKCE Google Contacts, importe
  analytics, upload 411/413, pago sin `idempotency_key`.
- Pipeline `pnpm check` aprobado: estructura, lint, formato, typecheck,
  84 + 10 + 24 + 412 + 407 pruebas (más 8 del inventariado), builds,
  Wrangler dry-run y escaneo del bundle. Sin despliegue.

## Rollback

Revertir el commit de este corte restaura el comportamiento previo. No hay
migraciones, datos ni recursos remotos que restaurar.
