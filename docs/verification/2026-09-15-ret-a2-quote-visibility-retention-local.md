# RET-A2 — evidencia local de visibilidad y retención total

Fecha: 2026-09-15 (America/Caracas)
Base: `main` limpio en `305c62a7e6394c3bd4a3d75d2764ebad18b877bc`
Rama: `codex/ret-a2-quote-visibility-retention`

## Cambio verificado

- QuotesPage congela al montar una ventana exacta de 30 días y envía
  `created_from` al endpoint privado. El Worker valida el timestamp y aplica
  `q.created_at >= ?` en Turso, por lo que el filtro cubre el conjunto completo
  devuelto por la consulta. `Mostrar anteriores` retira solo ese predicado;
  búsqueda, estado y la insignia de origen web siguen operando sobre el mismo
  conjunto. El API actual no tiene paginación para QuotesPage, así que no se
  oculta un subconjunto ya cargado en el navegador.
- La política conserva las opciones de 1/3/6/12/24 meses o Nunca y de 7/15/30/60
  días de aviso. El default nuevo es 3 meses y 30 días. La fecha final es
  `closed_at + retention_months`; el aviso/pending ocurre en esa fecha menos la
  gracia vigente al marcar, con tope en `closed_at`. `retention_purge_at` queda
  persistida y los cambios posteriores no mueven un pending ya comunicado.
- `Nunca` suspende tanto las nuevas marcas como las purgas, incluso si un
  pending ya venció; conserva `retention_purge_at` y lo reanuda solo al activar
  una política de meses. El endpoint expone `retention_paused` y
  `pending_purge_count`, y Settings muestra la suspensión, la fecha conservada,
  el conteo y la próxima ejecución.
- `0043_quote_retention_total_period.sql` es aditiva: cambia de 12 a 3 solo la
  fila que conserva `updated_by = 'migration:0041'` y añade
  `idx_quotes_created_at`. `0041` y `0042` no fueron modificadas.

## Archivos principales

- `packages/api-contract/src/index.ts` y
  `packages/api-contract/src/quote-retention-validators.ts`: query y respuesta
  estrictas.
- `apps/api-worker/src/quote-repository.ts` y
  `apps/api-worker/src/quote-retention-repository.ts`: filtros server-side,
  calendario, aviso, suspensión Never y purga existente.
- `apps/admin-ui/src/features/quotes/QuotesPage.tsx`, `quotes-api.ts`,
  `quote-list-window.ts` y `quotes.css`: control de ventana, búsqueda y
  responsive.
- `apps/admin-ui/src/features/settings/SettingsPage.tsx`: copy de plazo total,
  aviso previo y estado suspendido.
- `apps/api-worker/turso/migrations/0043_quote_retention_total_period.sql`.
- `SPECS.md`, `docs/STYLE.md`, `ROADMAP.md` y
  `docs/decisions/0023-closed-quote-retention.md`.

## Verificación

- Pruebas focales de contrato, Worker, repositorio y Settings: PASS.
- Prueba de QuotesPage: fecha exacta de 30 días, carga server-side por defecto y
  toggle a histórico: PASS.
- `pnpm check`: PASS el 2026-09-15. Pasaron estructura, lint, formato,
  TypeScript, 81 tests de `api-contract`, 10 de `domain`, 24 de `ui`, 397 de
  `admin-ui`, 374 de `api-worker`, 8 comprobaciones de inventario, build,
  Wrangler dry-run y escaneo del bundle (3 archivos sin marcadores de secretos).
  El agregado de `admin-ui` mostró únicamente el `ECONNREFUSED` esperado del
  fixture que intenta consultar `127.0.0.1:3000`; no hubo fallos.
- Revisión visual real con agent-browser 0.37.1 y datos sintéticos efímeros:
  QuotesPage verificado en escritorio `1280x900` y móvil `393x852`; Settings y
  la sección de retención verificados en ambos tamaños. Las lecturas de
  `window.innerWidth` fueron exactamente `1280`/`393`, `scrollWidth` coincidió
  y `overflow` fue `false` en ambos casos. La búsqueda, el control
  `Mostrar anteriores`, los badges, el resumen de retención, los dos selectores
  y el copy de `Nunca` quedaron visibles y accesibles. CUA no expuso un
  navegador, por lo que no se usó como evidencia.

## Integridad, rollback y límites

- SHA-256 local: `0041` =
  `2917910a6ac69e4382a2210ea44045b6a172cf797d5b5761634ddcb2332b43e1`;
  `0042` =
  `5d683e04b90c90c77a8a378bf5fd7bf224de11f6c3c9964ccef7b8031c8b4c7d`;
  `0043` =
  `6616873fae846b88aa1790b450ae9e64893167ced1f45b51c332740933f1d938`.
- El rollback funcional es apagar `QUOTE_RETENTION_ENABLED` y desplegar un SHA
  compatible; nunca reconstruye cotizaciones purgadas. Las tablas, historial,
  ledger y agregados permanecen disponibles. La reversión de la migración 0043
  no se hace con SQL destructivo; cualquier cambio de política se realiza por
  el endpoint owner-only y conserva fechas pending.
- No se crearon secretos, fixtures persistentes ni archivos `.env`/`.dev.vars`.
  No se tocaron producción, Vercel, DNS, Supabase ni el repositorio público.
