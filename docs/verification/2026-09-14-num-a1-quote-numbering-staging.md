# NUM-A1 — verificación de numeración en staging

- Fecha: 2026-09-14 (America/Caracas).
- Entorno: `publiex-admin-staging-v2` y
  `https://publiex-admin.publiex.workers.dev`.
- Código: merge `0e1007bf419da21bc07b35126589ada432f9ee44` del PR #71,
  integrado sin squash.
- Versión Worker: `318214a8-a995-4737-87a6-17c8d3866166`, publicada desde
  `main` con `--keep-vars` y cuenta staging `f999898998ad98b3625d53cf11a91d0d`.

## Migración y drift

El preflight de Turso mostró `0001`–`0039` aplicadas. Los 39 checksums
remotos coincidieron con los archivos versionados; no hubo drift. Se aplicó
`0040_quote_number_history.sql` en la consola SQL autenticada de Turso porque
el portapapeles del navegador no transfiere secretos al proceso local. La
aplicación idempotente ejecutó la tabla, el índice y el backfill, y registró en
`schema_migrations` el checksum local
`cf07d897c93cb1a8fa668e445b0726947fe3fc4ddfa78367110329067d5698f7`.

La verificación posterior mostró 40 migraciones con checksums coincidentes,
38 cotizaciones y 38 filas de historial tras el backfill. No se tocaron
producción, Vercel, DNS, Supabase ni datos reales.

## Smoke remoto autenticado

- `GET /api/v1/health` respondió `200` con `service: publiex-admin`,
  `status: ok` y `Cache-Control: no-store`.
- Desde una sesión Auth0 existente se abrió la lista de cotizaciones y el menú
  de acciones de una cotización web. La acción `Cambiar número` apareció en el
  bundle servido `index-W43w9QJo.js`.
- La cotización web `00039` se renumeró a `00150` con razón obligatoria. La
  lista y el detalle mostraron `00150`, revisión 2, origen Web, sin cliente y
  la misma línea/importe. Turso conservó las entradas `00039` (`backfill`) y
  `00150` (`renumbered`) en `quote_number_history`, con actor y request de la
  sesión.
- `document_sequences` quedó con `quote.next_value = 151`, `padding = 5` y
  prefijo vacío; `order` y `receipt` conservaron `next_value = 4`.
- El guard COT-A3 asociado a la cotización devuelve `guard_reference = 00150`,
  por lo que no puede reabrir la referencia pública anterior.
- Configuración mostró `Próximo número a emitir = 151` y dejó prefijo/relleno
  deshabilitados después de la emisión.

## Revisión visual y rollback

La revisión visual de escritorio confirmó lista, modal y detalle sin overflow;
el detalle mostró la acción `Cambiar número`, el nuevo número, botones de PDF,
edición, conversión y cierre, y la advertencia para documentos anteriores. El
override de viewport 393×852 se solicitó al único navegador Edge disponible,
pero `window.innerWidth` permaneció en 1272 y `innerHeight` en 507; por eso no
se presenta esta evidencia como una revisión móvil aprobada. El árbol y las
pruebas UI locales cubren la modal y los breakpoints, y el coordinador debe
repetir la captura móvil cuando disponga de un navegador que aplique ese
viewport.

Si NUM-A1 requiere rollback en staging, redeployar el SHA anterior compatible
del Worker administrativo. La migración, historial y cotizaciones se conservan;
no existe una operación de borrado para revertir una reserva histórica.
