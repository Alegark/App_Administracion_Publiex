# AGENTS.md — instrucciones para agentes

## Autoridad documental

1. El requisito explícito del dueño prevalece.
2. `SPECS.md` define alcance, arquitectura, datos y reglas de negocio.
3. `STYLE.md` define UX/UI y responsive.
4. `ROADMAP.md` define dependencias, gates y orden de implementación.
5. `README.md` resume el producto y el estado del repositorio.

No crear `SPEC.md`, `PROJECT_CONTEXT.md` ni `CONVERSATION_CONTEXT.md`; esas
fuentes duplicarían la documentación vigente.

## Estado y decisión vigente

- El 2026-08-13 el dueño aprobó cambiar V1 de local-first/Tauri/SQLite a una
  aplicación web online.
- Arquitectura objetivo: Workers Static Assets + Worker/API en el mismo origen,
  Turso Cloud como única base operativa y Cloudflare R2 para archivos.
- V1 requiere Internet para leer o escribir datos operativos. PWA puede cachear
  el shell, pero no convierte la app en offline-first.
- El scaffold Tauri/Rust/SQLite y la base `migration-staging/publiex-catalog.db`
  son trabajo histórico congelado. No continuarlos, borrarlos ni convertirlos
  en producción sin una aprobación nueva y específica.
- La web pública, el repositorio y Supabase/storage fueron auditados. Leer
  `docs/spikes/current-publiex-audit.md` y
  `docs/spikes/current-supabase-inventory.md`.
- La baseline web es `agent/publish-catalog-updates`, no `main`.
- Supabase y la web publicada siguen intactos como producción actual/rollback.
  No cambiar RLS, policies, datos, buckets o privilegios sin aprobación.
- El XLSX ya fue analizado; usar `docs/data/PRODUCT_CATALOG_MODEL.md`.
- Aún no existen recursos Cloudflare/Turso productivos creados desde este repo.

## Límites de arquitectura

- El navegador no accede directamente a Turso ni recibe credenciales R2.
- `apps/admin-ui` o el frontend sucesor solo compone UI y consume contratos.
- El Worker/API es dueño de autenticación, permisos, validación de entrada,
  rate limiting y acceso a servicios.
- Las reglas críticas de dinero, descuentos, IVA, estados, secuencias,
  snapshots y auditoría viven en módulos server-side testeables, no en React.
- Turso Cloud es la fuente operativa única V1 para catálogo y datos privados.
- R2 guarda binarios; Turso guarda claves, metadatos, posición, portada y
  checksum. Nunca persistir Base64 como formato definitivo.
- Cloudflare Web Analytics cubre visitas; eventos comerciales propios se
  registran en Turso sin PII innecesaria.
- No crear SQLite operativo, outbox local, Turso Sync, servidor LAN, pairing,
  Tauri o nuevo backend Rust para V1.
- El scaffold histórico no obliga a conservar sus límites de crates en la nueva
  implementación. La estructura definitiva requiere spike y propuesta.

Reglas de catálogo que permanecen:

- usar `product_variants`, no `product_sizes`;
- `0` es precio válido y se presenta `Gratis`; no equivale a precio ausente;
- adaptar el JSON legacy `products.sizes`, no copiar ese nombre al dominio;
- `stockQuantity` es disponibilidad pública simple, no inventario completo;
- portada y orden de imágenes son metadatos modificables.

## Entornos

- `staging`: cuenta personal, datos ficticios/sanitizados, recursos y secretos
  separados, despliegue preferente mediante Wrangler.
- `production`: cuenta empresarial Publiex, datos reales, dominio definitivo,
  secretos recreados e integración Git de producción.
- La infraestructura debe poder recrearse desde configuración versionada.
- No copiar secretos entre cuentas ni guardar IDs rígidos cuando una variable
  por entorno sea suficiente.
- Copiar R2 entre cuentas con herramienta S3-compatible y verificar conteos,
  bytes y SHA-256.

## Flujo de trabajo

- Antes de modificar código, dependencias, contratos, esquema, datos,
  configuración, infraestructura o servicios externos, presentar cambio exacto,
  impacto, alternativas, riesgos, verificación y rollback; esperar aprobación.
- Esta aprobación documental no autoriza crear buckets, bases, Workers,
  proyectos Pages, tokens, DNS, commits, pushes o deploys.
- Una aprobación aplica únicamente al cambio consultado.
- La inspección de solo lectura y la documentación están permitidas.
- Leer solo las secciones relevantes de `SPECS.md` y `STYLE.md`.
- Inspeccionar patrones antes de crear archivos.
- Implementar cortes verticales pequeños y verificables.
- Registrar decisiones durables en `docs/decisions/`.
- Registrar ambigüedades como `TODO/DECISION`; no inventar respuestas.
- No mover archivos raíz de documentación sin aprobación.
- No introducir secretos, credenciales ni datos reales en fixtures.
- Los documentos de spikes anteriores son evidencia histórica. Si contradicen
  la arquitectura vigente, manda `SPECS.md` y debe constar que fueron
  sustituidos, no deben reinterpretarse como tareas activas.

## Verificación

- Estructura: `pnpm verify:structure`
- Lint: `pnpm lint`
- Formato: `pnpm format:check`
- TypeScript: `pnpm typecheck`
- Tests: `pnpm test`
- Build: `pnpm build`
- Pipeline: `pnpm check`

Una tarea no está terminada si rompe móvil, escritorio, precisión monetaria,
snapshots, privacidad, autenticación, aislamiento de entornos o rollback.

## Próxima tarea

Continuar la Fase 2 desde el primer corte local ya aprobado e implementado:

1. revisar `docs/verification/2026-08-13-online-foundations.md` y confirmar que
   el estado del repositorio coincide;
2. conservar como gate el smoke local SPA → `/api/v1/health` ya aprobado;
3. preparar para aprobación separada la autenticación mínima con Cloudflare
   Access OTP y las rutas `/api/v1/session` y `/api/v1/control`;
4. no crear cuentas, recursos, secretos ni desplegar sin aprobación específica.

Una IA menor puede ejecutar cargas mecánicas o UI contra contratos cerrados,
pero no decidir seguridad, esquema, migración, infraestructura, cutover ni
gestión de secretos.
