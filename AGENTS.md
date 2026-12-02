# AGENTS.md — instrucciones para agentes

## Autoridad documental

1. El requisito explícito del dueño prevalece.
2. `SPECS.md` define alcance, arquitectura, datos y reglas de negocio.
3. `docs/STYLE.md` define UX/UI y responsive.
4. `ROADMAP.md` define dependencias, gates y el único estado vigente.
5. `README.md` orienta a personas; no reemplaza el estado del roadmap.

`docs/decisions/` conserva decisiones y motivos. `docs/verification/` contiene
evidencia fechada y `docs/spikes/` investigación; ninguno define por sí solo el
trabajo siguiente. Los documentos `docs/tasks/T-xxx` son registros de ejecución,
no una cola vigente.

No crear `SPEC.md`, `PROJECT_CONTEXT.md` ni `CONVERSATION_CONTEXT.md`; esas
fuentes duplicarían la documentación vigente.

## Decisión vigente

- El 2026-08-13 el dueño aprobó cambiar V1 de local-first/Tauri/SQLite a una
  aplicación web online.
- Arquitectura objetivo: Workers Static Assets + Worker/API en el mismo origen,
  Turso Cloud como única base operativa y Cloudflare R2 para archivos.
- "Mismo origen" aplica por aplicación. La web pública y el administrativo son
  frontends, Workers, orígenes, dominios y pipelines separados según
  `docs/decisions/0011-separated-public-admin-deployments.md`.
- `Alegark/CatalogoPubliex` es la aplicación pública y este repositorio es el
  administrativo. `/catalog` en `apps/admin-ui` es transitorio: debe
  extraerse/adaptarse antes del cutover y no pertenece al bundle administrativo
  final.
- Producción pública usa `www.publiexmaracaibo.com`; producción administrativa
  usa `admin.publiexmaracaibo.com` y Cloudflare Access deny-by-default. Access
  no se coloca delante de la web pública.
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
- El estado comprobado, la diferencia entre local y staging y el próximo corte
  se mantienen exclusivamente en `ROADMAP.md`. No copiar aquí números de tests,
  migraciones, versiones desplegadas ni tareas siguientes.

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
- La aprobación de un corte sí incluye su cierre Git ordinario después de pasar
  todos los gates: commit convencional, push de su rama corta y creación o
  actualización del pull request. La integración y eliminación de la rama
  también están autorizadas cuando el PR corresponde exactamente al corte,
  `main` no presenta una divergencia incompatible y todas las verificaciones
  están aprobadas. Ver `docs/decisions/0013-git-delivery-workflow.md`.
- Esta autorización permanente no incluye `force-push`, reescritura de
  historial, mezcla de cambios ajenos, despliegues, migraciones remotas,
  buckets, bases, Workers, proyectos Pages, tokens, DNS, secretos ni otros
  cambios de infraestructura o servicios externos.
- Una aprobación aplica únicamente al cambio consultado.
- La inspección de solo lectura y la documentación están permitidas.
- Leer solo las secciones relevantes de `SPECS.md` y `docs/STYLE.md`.
- Inspeccionar patrones antes de crear archivos.
- Implementar cortes verticales pequeños y verificables.
- Registrar decisiones durables en `docs/decisions/`.
- Registrar ambigüedades como `TODO/DECISION`; no inventar respuestas.
- No mover archivos raíz de documentación sin aprobación.
- No introducir secretos, credenciales ni datos reales en fixtures.
- Los documentos de spikes anteriores son evidencia histórica. Si contradicen
  la arquitectura vigente, manda `SPECS.md` y debe constar que fueron
  sustituidos, no deben reinterpretarse como tareas activas.

### Entrega Git obligatoria por corte

- `main` es la fuente integrada y verificada del código; no representa por sí
  sola un despliegue a producción.
- Cada corte nuevo parte de `main` en una rama corta con un nombre descriptivo
  y un prefijo neutral (`fix/...`, `feat/...`, `docs/...`, etc.). No usar
  `codex/` en ramas nuevas salvo solicitud explícita del dueño. Una rama no
  permanece abierta para recibir módulos o planes distintos.
- Antes del commit: revisar el diff y el estado del árbol, excluir secretos y
  artefactos, actualizar la evidencia necesaria y ejecutar `pnpm check`; si hay
  UI, completar además la revisión responsive por navegador indicada por el
  corte.
- Al completar el plan, Luna debe considerar commit, push y pull request parte
  de la definición de terminado aunque el dueño no esté presente. No debe dejar
  un corte verificado únicamente en el disco local.
- El cierre Git y las operaciones de GitHub se ejecutan desde la terminal
  integrada de la app de Codex con `git` y GitHub CLI (`gh`) cuando estén
  disponibles. No abrir el navegador para redactar, crear o actualizar un PR.
- Antes de commit/push/PR, comprobar `gh auth status`. Si falta la sesión,
  pedir al dueño que complete `gh auth login` y continuar por CLI después; no
  pedir, copiar ni guardar tokens o contraseñas. El navegador queda reservado
  para ese inicio de sesión cuando GitHub CLI lo requiera y para la revisión
  visual de UI.
- Una vez que el implementador y el revisor técnico terminaron el código, las
  correcciones y los gates, el cierre Git puramente mecánico lo ejecuta el
  responsable de entrega: comprobar el estado y el diff ya aprobado, crear el
  commit, hacer push, crear/actualizar el PR, observar sus checks e integrarlo.
  No necesita repetir el razonamiento técnico mientras no aparezca una decisión
  o anomalía.
- El responsable de entrega no modifica código, resuelve conflictos, amplía
  alcance, decide qué cambios ajenos incluir ni sustituye una verificación
  faltante. Si el árbol no está limpio después del commit, `main` diverge, un
  check falla o el PR tiene conflictos, se detiene y devuelve el corte al
  implementador/revisor técnico.
- El PR se integra sin squash para conservar los commits del corte, salvo que
  el dueño pida otra estrategia. Después del merge se comprueba que `main` y
  `origin/main` coincidan y se elimina la rama local y remota.
- Si `main` avanzó de forma incompatible, aparecen conflictos, el árbol incluye
  cambios ajenos o falla un gate, detener la entrega y reportar el estado; no
  mezclar, descartar, forzar ni crear ramas de recuperación automáticamente.
- Staging y producción se despliegan por SHA exacto y conservan sus gates y
  autorizaciones independientes. Un push o merge nunca implica un deploy.

## Contexto mínimo por tarea

No leer todos los documentos por defecto. Empezar con `AGENTS.md` y la sección
`Estado vigente y siguiente corte` de `ROADMAP.md`; después cargar solo esto:

| Tipo de tarea | Lectura adicional mínima |
|---|---|
| Regla funcional, dominio o API | Sección relacionada de `SPECS.md` y código/tests afectados |
| UI o responsive | Sección relacionada de `docs/STYLE.md`, matriz del `ROADMAP.md` y componente equivalente |
| Catálogo o migración | `docs/data/PRODUCT_CATALOG_MODEL.md` y auditoría indicada por `SPECS.md` |
| Arquitectura o seguridad | ADR vigente y sección relacionada de `SPECS.md` |
| Verificación de un corte | Nota más reciente de `docs/verification/` citada por `ROADMAP.md` |
| Diseño externo | `docs/design/` únicamente; no gobierna implementación ni estado |

Si un documento fechado contradice `ROADMAP.md`, tratarlo como evidencia
histórica y registrar la discrepancia; no reabrir trabajo terminado por su cuenta.

## Uso de skills y subagentes

- Las skills son protocolos de trabajo, no nuevas fuentes de requisitos.
- Usar solo la skill pertinente; no encadenar metodologías para una tarea simple.
- En el flujo vigente de Codex cada corte usa una sola identidad Luna `max` para
  implementar y revisar. No crear agentes auxiliares para auditoría,
  recuperación, briefs, documentación o segundas opiniones; esas tareas
  pertenecen al agente principal o a Sol documental cuando el dueño lo pida.
- Luna completa el módulo, conserva el contexto, revisa código/pruebas/UI,
  aplica sus correcciones y vuelve a comprobar el mismo diff. No crear un
  implementador o revisor nuevo por cada task o fix.
- La revisión entra después de la implementación, valida código, pruebas y la UI
  mediante navegador cuando exista superficie visual, y revalida el mismo diff
  después de las correcciones. No crear revisores técnicos y visuales separados.
- Orden obligatorio: implementar → verificar localmente → revisar por web/código
  → corregir con el mismo implementador → comprobar → actualizar documentación.
- No mantener subagentes auxiliares activos. Si Luna falla o pierde contexto,
  detener el corte y reportarlo; no encadenar agentes de recuperación de forma
  automática. Un reemplazo requiere una decisión explícita del agente principal.
- No usar un protocolo genérico que exija agentes frescos por task cuando
  contradiga este límite; la política de este repositorio prevalece.
- Cada subagente recibe objetivo, archivos permitidos, secciones exactas de
  contexto, criterios de aceptación y verificación; no recibe todos los `.md`.
- El agente principal revisa resultados, resuelve conflictos y ejecuta la
  verificación integrada.
- Un subagente puede auditar o implementar contra contratos cerrados, pero no
  decide seguridad, esquema, migración, infraestructura, cutover ni secretos.

### Ejecución vigente en Codex

- Codex es el único entorno activo de implementación. La configuración `.omp/`
  se conserva como evidencia histórica y no gobierna cortes nuevos.
- GPT-5.6 Luna con razonamiento `max` es el único modelo autorizado para
  implementar código, corregirlo, ejecutar verificaciones y revisar el mismo
  corte. No usar Luna `high` como implementador mientras esta decisión siga
  vigente.
- El cierre Git mecánico posterior a un corte ya aprobado se asigna al
  responsable de entrega y puede incluir commit, push, PR, espera de checks,
  merge y eliminación de rama bajo la decisión 0013. Esta excepción no autoriza
  editar archivos ni reinterpretar resultados.
- Sol no implementa código, no ejecuta pruebas, no despliega y no administra
  Cloudflare, Turso, R2, Supabase, secretos o datos. Sol `medium` se reserva para
  preparar o corregir documentación y planes cuando el dueño lo solicite de
  forma expresa.
- No invocar Luna y Sol en cadena por rutina. El plan debe quedar cerrado antes
  de cambiar a Luna `max`; después Luna conserva el contexto hasta implementar,
  revisar, corregir y comprobar el corte.
- No crear subagentes auxiliares. Si se delega dentro de Codex, como máximo hay
  una identidad Luna `max` activa para el corte. El agente principal conserva
  integración, aprobaciones, revisión del árbol y operaciones externas.
- Luna recibe objetivo cerrado, archivos permitidos, dependencias, criterios de
  aceptación, pruebas, riesgos, rollback y fuera de alcance. Si falta una
  decisión de seguridad, esquema, migración, infraestructura, cutover o
  secretos, debe detenerse y devolverla al agente principal.
- Commit, push, pull request e integración del corte siguen la autorización
  permanente y los gates de `docs/decisions/0013-git-delivery-workflow.md`.
  Despliegue, migraciones remotas, creación de recursos y cambios de secretos
  requieren aprobación separada del dueño.
- La revisión final de UI usa navegador y visión en escritorio y móvil; una
  prueba automática o un build no aprueban por sí solos la apariencia.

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

## Estado y próxima tarea

Consultar únicamente `ROADMAP.md`. Antes de afirmar que un avance local está en
staging, exigir evidencia del despliegue o smoke correspondiente. Un archivo
presente, una prueba unitaria o una pantalla visible no demuestran por sí solos
que el flujo remoto esté operativo.
