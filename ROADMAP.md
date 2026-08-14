# ROADMAP — Publiex Administrativo V1 online

> Última revisión: 2026-08-13.  
> Decisión vigente: Workers Static Assets + Worker/API en el mismo origen,
> Turso Cloud como base única y Cloudflare R2 para archivos. El scaffold local-first queda congelado. La web y
> Supabase no se retiran hasta tener el reemplazo completo, validado y aprobado.

## Reglas de ejecución

- [ ] Leer `AGENTS.md`, `README.md`, las secciones relevantes de `SPECS.md` y
  `STYLE.md` antes de actuar.
- [ ] Trabajar por cortes verticales pequeños: contrato → esquema → API → UI →
  tests → verificación.
- [ ] Presentar cambio, impacto, alternativas, riesgos, verificación y rollback
  antes de cualquier implementación o modificación externa.
- [ ] No extender una aprobación a datos, infraestructura, commits, pushes,
  despliegues o decisiones adyacentes.
- [ ] No continuar tareas históricas de SQLite/Tauri/LAN/sync local.
- [ ] Mantener Supabase y la web actual intactos como rollback hasta el cutover.
- [ ] Mantener staging y producción separados desde el primer recurso.
- [ ] No exponer secretos de Turso/R2 al navegador.
- [ ] Usar `TODO/DECISION` cuando una respuesta cambie seguridad, datos o alcance.
- [ ] Mantener responsive móvil/escritorio como gate de cada corte.

## Fase 0 — Evidencia y cambio de arquitectura

- [x] Auditar web actual, rama activa, repositorio, Supabase y storage.
- [x] Perfilar XLSX y documentar el modelo de catálogo.
- [x] Crear snapshot de datos y SQLite de staging como evidencia reversible.
- [x] Comparar drift XLSX vs snapshot actual.
- [x] Aprobar Cloudflare R2 para imágenes y banners.
- [x] Aprobar aplicación web online y retirar SQLite/local-first del objetivo V1.
- [x] Aprobar cuenta personal para staging y cuenta empresarial para producción.
- [x] Actualizar documentación raíz y registrar ADR del cambio.
- [x] Entregar propuesta del spike online en
  `docs/spikes/online-platform-architecture.md`.
- [ ] Incorporar de forma controlada logos, PDF y assets de referencia al repo.
- [ ] Verificar flujos actuales de WhatsApp, PDF, uploads y analítica como
  baseline antes de reemplazarlos.

Gate:

- [x] No existen contradicciones activas sobre la arquitectura objetivo.
- [x] La web/Supabase actuales permanecen sin modificaciones.
- [x] La evidencia histórica está marcada como sustituida, no eliminada.

## Fase 1 — Spike de plataforma online

### Estructura y reutilización

- [x] Inventariar componentes y lógica reutilizable del prototipo administrativo.
- [x] Inventariar frontend/API reutilizables de `CatalogoPubliex`.
- [x] Proponer si se mantienen repositorios coordinados o se crea una estructura
  web compartida; no mover código todavía.
- [x] Definir módulos server-side para dinero, estados, secuencias, snapshots y
  auditoría.

### Cloudflare

- [x] Aprobar Workers Static Assets como runtime del administrativo.
- [x] Diseñar Worker/API, rutas, bindings, límites de CPU y observabilidad.
- [x] Definir configuración reproducible de `staging` y `production`.
- [x] Definir nombres de proyectos, buckets y variables sin crear recursos.
- [x] Definir Web Analytics, Workers Logs y eventos comerciales propios.

### Seguridad

- [x] Proponer Cloudflare Access OTP como login V1; pendiente de aprobación.
- [x] Definir rol V1, expiración/revocación mediante Access y controles de origen.
- [x] Definir rate limiting, validación, auditoría y política de mismo origen.
- [x] Definir carga mediada por Worker y alternativa firmada sin credenciales.
- [x] Definir tratamiento de PII, logs y datos de staging.

### Turso y backups

- [x] Proponer Turso Cloud remoto + `@tursodatabase/serverless`; pendiente de
  aprobación.
- [x] Adaptar el modelo normalizado a Turso como fuente completa, no subset.
- [x] Definir concurrencia/revisión optimista, transacciones e idempotencia.
- [x] Definir PITR, exports y recuperación aislada de Turso.
- [x] Definir exportación de metadatos y manifest de R2 para recuperación.

Gate:

- [x] Existe una propuesta exacta con costes, límites, seguridad y rollback.
- [x] El dueño aprueba por separado el primer corte de implementación.

## Fase 2 — Fundaciones reproducibles de staging

- [x] Ajustar el scaffold al runtime web aprobado sin borrar el histórico.
- [ ] Configurar lint, formato, typecheck, tests y build reproducible.
- [ ] Crear configuración por entorno sin secretos en Git.
- [x] Implementar `/api/v1/health` y conexión frontend → Worker.
- [x] Completar smoke ejecutado frontend → Worker (`health` y SPA HTTP 200).
- [ ] Implementar autenticación/sesión mínima y una ruta privada de control.
- [ ] Implementar acceso Turso exclusivamente desde Worker.
- [ ] Añadir observabilidad sin PII y manejo uniforme de errores.
- [ ] Desplegar staging mediante Wrangler solo tras aprobación específica.

Gate:

- [ ] Staging funciona en cuenta personal y no contiene datos reales.
- [ ] El bundle del navegador no contiene tokens Turso/R2.
- [ ] Una operación autorizada atraviesa UI → Worker → Turso de staging.
- [ ] Móvil y escritorio pasan smoke test.

## Fase 3 — Datos operativos y catálogo

- [ ] Crear migraciones Turso versionadas para empresa, configuración,
  secuencias, auditoría, clientes y catálogo.
- [ ] Implementar UUID, revisión optimista, soft-delete y timestamps.
- [ ] Implementar dinero entero, tasas y redondeo aprobados.
- [ ] Implementar clientes persona/empresa, búsqueda y ficha.
- [ ] Implementar categorías, productos, variantes, keywords y descuentos.
- [ ] Separar `activo` de `is_web_visible`.
- [ ] Preservar `0` como `Gratis` y `stockQuantity` como disponibilidad simple.
- [ ] Implementar pickers reutilizables y estados responsive completos.

Gate:

- [ ] Clientes y productos se crean, editan, archivan y encuentran en Turso.
- [ ] Los cálculos no usan floats y pasan tests conocidos.
- [ ] Con Internet caído, la UI comunica indisponibilidad sin afirmar guardado.

## Fase 4 — R2, imágenes y banners

- [ ] Crear esquema de metadatos para objetos, posición, portada y borrado.
- [ ] Definir rutas `products/`, `banners/` y `documents/`.
- [ ] Implementar optimización de imagen y límites de formato/tamaño.
- [ ] Implementar carga segura, checksum, reordenamiento, portada y eliminación.
- [ ] Implementar gestión de banners desde el administrativo.
- [ ] Crear manifest reproducible de objetos y reporte de faltantes.
- [ ] Probar un lote pequeño; autorizar después la migración masiva.

Gate:

- [ ] Ningún archivo se almacena Base64/BLOB en Turso.
- [ ] Conteos, bytes y SHA-256 coinciden entre origen y R2.
- [ ] Una IA menor puede ejecutar el lote mediante script sin tomar decisiones.

## Fase 5 — Cotizaciones, pedidos, pagos y documentos

- [ ] Implementar snapshots históricos completos.
- [ ] Implementar cotizaciones, personalizados y conversión a pedido.
- [ ] Implementar estados de pedido y `cut_requested` como flag independiente.
- [ ] Implementar pagos multimoneda, saldo y tasa histórica.
- [ ] Implementar secuencias e idempotencia seguras en entorno online.
- [ ] Implementar presupuesto y recibo con preview y PDF.
- [ ] Permitir elegir imagen del producto/R2 o archivo autorizado para presupuesto.
- [ ] Verificar todos los flujos en escritorio y móvil.

Gate:

- [ ] Quote → order → payment → done → delivered conserva trazabilidad.
- [ ] Cambiar catálogo/tasa no altera documentos históricos.
- [ ] PDF y recibo respetan logo, columnas y paginación aprobados.

## Fase 6 — Dashboard, informes, marketing y analítica

- [ ] Implementar dashboard operativo y métricas verificables.
- [ ] Implementar informes de ventas, productos, clientes y pagos.
- [ ] Implementar campañas, destinatarios, respuesta y compra atribuida.
- [ ] Integrar Cloudflare Web Analytics para visitas y rendimiento.
- [ ] Instrumentar eventos comerciales propios en Turso sin PII innecesaria.
- [ ] Implementar email con consentimiento, baja, rebotes y reintentos.
- [ ] Implementar exportes PDF/XLSX/CSV según corresponda.

Gate:

- [ ] Cada métrica coincide con consultas de control.
- [ ] Visitas técnicas y conversiones comerciales están diferenciadas.
- [ ] Ninguna campaña se envía sin confirmar destinatarios.

## Fase 7 — Migración ensayada y producción empresarial

- [ ] Generar backup completo de Supabase y manifest de Storage.
- [ ] Transformar Supabase → Turso staging con reporte de excepciones.
- [ ] Copiar Storage → R2 staging y verificar checksums.
- [ ] Comparar catálogo, tasa, banners, carrito, WhatsApp, PDF y analítica.
- [ ] Crear cuenta/recursos de producción únicamente tras aprobación.
- [ ] Recrear secretos; nunca copiarlos desde staging o Git.
- [ ] Migrar Turso y R2 a producción mediante scripts repetibles.
- [ ] Vincular la integración Git de producción y configurar el dominio.
- [ ] Ejecutar smoke, seguridad, responsive, carga y restauración.
- [ ] Conservar Supabase/Vercel como rollback durante el período acordado.
- [ ] Retirar producción anterior solo con aprobación final separada.

Gate:

- [ ] Conteos, integridad, bytes y checksums coinciden.
- [ ] Producción pertenece a la cuenta empresarial, no a la personal.
- [ ] DNS/SSL y rollback fueron ensayados.
- [ ] Existen backups y restauración demostrada.

## Fase 8 — Hardening y entrega

- [ ] Auditar autenticación, autorización, rate limiting, secretos y PII.
- [ ] Verificar límites gratuitos y alertas de consumo.
- [ ] Probar fallos de Cloudflare, Turso y R2 con mensajes accionables.
- [ ] Verificar accesibilidad, móvil, tablet y escritorio.
- [ ] Documentar deploy, rollback, backup, restauración y rotación de secretos.
- [ ] Entregar operación sin depender del agente que la construyó.

## Plantilla de tareas delegadas

- **Objetivo:** resultado único y observable.
- **Contexto:** secciones exactas de `SPECS.md`, `STYLE.md` y archivos relevantes.
- **Dependencias:** gates previos y aprobación aplicable.
- **Archivos/servicios permitidos:** alcance explícito.
- **Acceptance criteria:** checklist verificable.
- **Verification:** pruebas automáticas y manuales.
- **Rollback:** cómo regresar sin perder datos.
- **Fuera de alcance:** decisiones no delegables.
- **Entrega:** diff, resultados, riesgos y evidencia.

## Próximo corte propuesto

Ejecutar únicamente el spike de Fase 1 y presentar al dueño:

- estructura/reutilización recomendada;
- contrato Worker/API y autenticación;
- esquema Turso completo y estrategia R2;
- configuración staging/production;
- plan Supabase → Turso/R2 con rollback;
- primer corte de código exacto.

Esta ruta documental no autoriza crear recursos, modificar código, migrar datos,
hacer commit/push o desplegar.
