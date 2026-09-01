# ADR-0002 — Aplicación en línea con Cloudflare, Turso y R2

- Estado: aceptada
- Fecha: 2026-08-13
- Reemplaza: decisiones de infraestructura local de ADR-0001
- Relacionado con: `SPECS.md` §§3–4, 25–30, 33, 38 y `ROADMAP.md`
- Complementada por: `0011-separated-public-admin-deployments.md`, que aplica
  el patrón frontend + Worker/API a dos aplicaciones y orígenes independientes.

## Contexto

La arquitectura local-first añadía Tauri, Rust, SQLite operativo, servidor LAN,
outbox y conflictos de sincronización. El dueño prefiere una sola aplicación
accesible desde escritorio y teléfono, acepta que las escrituras requieran
internet y quiere probar primero en su cuenta personal antes de entregar
producción a una cuenta empresarial de Publiex.

La web pública y Supabase actuales deben seguir funcionando hasta que el reemplazo
esté completo, validado y aprobado.

## Decisión

- V1 será una aplicación web/PWA responsive y 100 % en línea.
- El frontend se alojará mediante Workers Static Assets, con el Worker/API en el
  mismo origen. Esta opción fue confirmada por el spike de plataforma online.
- Un Cloudflare Worker será la única puerta a operaciones administrativas,
  autenticación, autorización y secretos.
- Turso Cloud será la única base operativa de catálogo y administración.
- Cloudflare R2 almacenará imágenes, banners y documentos. Turso guardará solo
  metadata, orden y keys/URLs; nunca Base64 o BLOB permanente.
- No habrá SQLite operativo, Tauri, servidor LAN, outbox ni Turso Sync en V1.
- El navegador nunca recibirá tokens administrativos de Turso ni credenciales R2.
- Staging usará la cuenta personal con datos ficticios/saneados. Producción se
  recreará en una cuenta empresarial separada, con secretos nuevos y permisos
  mínimos; no se transferirán credenciales personales.
- La web actual, Vercel y Supabase permanecen intactos como rollback hasta un
  cutover explícitamente aprobado.
- Cloudflare Web Analytics cubre visitas/rendimiento, los logs del Worker cubren
  diagnóstico y Turso guarda eventos propios del negocio.

## Consecuencias

- Escritorio y móvil comparten una sola aplicación y la misma verdad de datos.
- Se elimina la complejidad de sincronización local y sus conflictos.
- Una caída de internet impide guardar; la UI no puede prometer operación offline.
- El Worker y el modelo de sesiones pasan a ser frontera crítica de seguridad.
- Los backups de Turso y R2 son independientes y deben restaurarse de forma
  coordinada mediante manifests y checksums.
- La promoción staging → producción es recreación reproducible, no clonación de
  una cuenta personal.

## Verificación requerida

- Spike de runtime Cloudflare, SDK Turso, auth/sesiones y R2.
- Pruebas de rutas públicas/privadas, CORS, CSRF, rate limiting y secretos.
- Importación ensayada con conteos, relaciones, bytes y SHA-256.
- Smoke tests desktop/móvil y restauración aislada antes del cutover.

## Rollback

Mientras no exista aprobación de cutover, no se modifica ni retira la web pública,
Supabase Storage/base de datos ni su deployment actual. En producción nueva, cada
migración requiere export previo y procedimiento reversible documentado.
