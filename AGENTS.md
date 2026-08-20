# AGENTS.md — instrucciones para agentes

## Autoridad documental

1. El requisito explícito del dueño prevalece.
2. `SPECS.md` define alcance, arquitectura, datos y reglas de negocio.
3. `STYLE.md` define UX/UI y responsive.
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

## Contexto mínimo por tarea

No leer todos los documentos por defecto. Empezar con `AGENTS.md` y la sección
`Estado vigente y siguiente corte` de `ROADMAP.md`; después cargar solo esto:

| Tipo de tarea | Lectura adicional mínima |
|---|---|
| Regla funcional, dominio o API | Sección relacionada de `SPECS.md` y código/tests afectados |
| UI o responsive | Sección relacionada de `STYLE.md`, matriz del `ROADMAP.md` y componente equivalente |
| Catálogo o migración | `docs/data/PRODUCT_CATALOG_MODEL.md` y auditoría indicada por `SPECS.md` |
| Arquitectura o seguridad | ADR vigente y sección relacionada de `SPECS.md` |
| Verificación de un corte | Nota más reciente de `docs/verification/` citada por `ROADMAP.md` |
| Diseño externo | `docs/design/` únicamente; no gobierna implementación ni estado |

Si un documento fechado contradice `ROADMAP.md`, tratarlo como evidencia
histórica y registrar la discrepancia; no reabrir trabajo terminado por su cuenta.

## Uso de skills y subagentes

- Las skills son protocolos de trabajo, no nuevas fuentes de requisitos.
- Usar solo la skill pertinente; no encadenar metodologías para una tarea simple.
- Cada corte usa como máximo dos identidades de subagente: un implementador y
  un revisor. No crear agentes auxiliares para auditoría, recuperación, briefs,
  documentación o segundas opiniones; esas tareas pertenecen al agente principal.
- El implementador completa el módulo, conserva su contexto y aplica todas las
  correcciones del revisor. No crear un implementador nuevo por cada task o fix.
- El revisor entra después de la implementación, valida código, pruebas y la UI
  mediante navegador cuando exista superficie visual, y revalida el mismo diff
  después de las correcciones. No crear revisores técnicos y visuales separados.
- Orden obligatorio: implementar → verificar localmente → revisar por web/código
  → corregir con el mismo implementador → comprobar → actualizar documentación.
- Nunca mantener más de dos subagentes activos. Si un proveedor o agente falla,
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

### Asignación de modelos

| Trabajo | Modelo preferido | Límite |
|---|---|---|
| Frontend, tests o documentación de bajo riesgo, sin secretos, PII ni datos reales | Muse Spark 1.2 Contributor mediante OpenCode Go (`opencode-go/muse-spark-1.2-contributor`) | Requiere aprobación explícita para enviar archivos privados porque el proveedor puede usar prompts/completions para entrenamiento; usar solo CLI aislada mientras el adaptador Codex Router responda HTTP 400 |
| Trabajo mecánico y de bajo riesgo: documentación derivada, fixtures, inventarios, cambios repetitivos, CSS simple y pruebas ya especificadas | MiMo-V2.5 mediante OpenCode Go (`router_opencode_go_mimo_v2_5`) | Opción de menor costo; recibe alcance y archivos cerrados, no interpreta ambigüedades ni decide contratos |
| Implementación contra contrato cerrado: TypeScript, tests, Worker, repositorios, SQL aditivo, React y CSS | DeepSeek V4 Flash mediante OpenCode Go (`router_opencode_go_deepseek_v4_flash`) | Implementador principal cuando MiMo no sea suficiente; no decide arquitectura, seguridad, esquema ni aprueba su propio trabajo |
| Revisión técnica previa/posterior de contratos, integración, Turso y cambios multiarchivo | DeepSeek V4 Pro mediante OpenCode Go (`router_opencode_go_deepseek_v4_pro`) | Revisor acotado; no implementa trabajo rutinario y devuelve instrucciones concretas para MiMo o Flash |
| Revisión integrada, seguridad, inconsistencias difíciles y validación visual | GPT-5.6 Luna nativo con razonamiento `max` | Reservado para escalación o cierre de corte; usa visión cuando corresponda y no revisa cada archivo |
| Arquitectura, esquema, secretos, migración y cierre | Agente principal | Resuelve decisiones, controla aprobaciones y acepta o rechaza el corte |

- Especificar siempre el modelo al crear el subagente; no depender de herencia.
- Muse Contributor no recibe `.env`, secretos, credenciales, PII, datos reales,
  dumps, logs sensibles ni código sin aprobación explícita de exposición. Si la
  aprobación o el adaptador falla, el agente principal aplica el parche local o
  usa el siguiente modelo permitido; no crea agentes de recuperación.
- MiMo-V2.5 recibe primero el trabajo mecánico con criterios de aceptación
  explícitos. Si encuentra una decisión, interacción compleja o fallo no
  previsto, se detiene y lo devuelve; no amplía el alcance.
- DeepSeek V4 Flash recibe la implementación sustantiva cuando el agente
  principal y, si corresponde, Pro cerraron el contrato. Si encuentra una
  decisión no cerrada, se detiene y la devuelve; no la inventa.
- DeepSeek V4 Pro revisa briefs y diffs de API, Turso, concurrencia o cambios
  multiarchivo. No repetir auditorías completas ni usar Pro para trabajo
  mecánico que MiMo o Flash puedan resolver.
- Luna nativo `max` se reserva para arquitectura, seguridad, discrepancias
  difíciles, responsive/visión y revisión final integrada de cada corte; no
  se usa para revisar cada archivo.
- Jerarquía para elegir, no para ejecutar en cadena: MiMo-V2.5 o DeepSeek V4
  Flash como único implementador; DeepSeek V4 Pro o Luna nativo `max` como único
  revisor según el riesgo. No invocar todos los niveles para el mismo corte.
- No escalar por preferencia. Escalar solo si el modelo anterior encuentra una
  decisión fuera de su autoridad, no resuelve un fallo previsto tras una
  corrección dirigida o el riesgo exige el nivel siguiente.
- No ejecutar dos implementadores en paralelo sobre archivos compartidos. El
  implementador elegido corrige todos los hallazgos del único revisor elegido.
- Reutilizar implementador y revisor durante todo el corte. Si el contexto se
  degrada o el proveedor falla, detenerse antes de crear un reemplazo.
- La revisión final responsive usa navegador y visión; el implementador no
  puede aprobar por sí solo la apariencia final.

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
