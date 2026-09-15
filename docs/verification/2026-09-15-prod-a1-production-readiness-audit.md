# PROD-A1 — auditoría documental de readiness productiva

Fecha: 2026-09-15

Estado: auditoría read-only cerrada; el rollout productivo queda bloqueado por
falta de cuenta y recursos empresariales identificables, backups demostrados,
restauración ensayada y gates de cutover. No se hicieron mutaciones externas.

## Alcance y fuentes

Se inspeccionaron el estado Git de los dos repositorios, las configuraciones
versionadas de Wrangler, el inventario acotado de Cloudflare, la lista de bases
visible en Turso, los hostnames staging/producción y la Fase 7 de `ROADMAP.md`.
No se leyeron, copiaron ni almacenaron secretos, tokens, sitekeys, datos reales
ni identificadores de cuenta.

La fuente integrada administrativa está en `main` y `origin/main` en
`d82cb8b788bffc4289be42e347fce76813efaa91`; el código RET-A2 está en su padre
`c186bdc03129ed0ac25b140a18c229f05c8c5131`. El repositorio público está limpio
en `agent/publish-catalog-updates` y `origin/agent/publish-catalog-updates`, en
`924c8dbb29668dfc76792fcf292bb427cd857efc`. Ambos árboles estaban limpios y no
se modificó código.

## Inventario confirmado

### Cloudflare

- La sesión autenticada disponible pertenece únicamente a la cuenta personal
  usada para staging; no identifica ni permite operar una cuenta empresarial.
- El Worker administrativo staging visible es `publiex-admin`; su configuración
  versionada usa el bucket `publiex-admin-staging-private`, scope
  `staging-private` y cron `*/5 * * * *`.
- El Worker público staging visible es `publiex-web-staging`; su configuración
  usa el mismo bucket staging mediante el binding mediado y mantiene separadas
  las flags públicas.
- La lista de versiones confirma historial suficiente para rollback en ambos
  Workers. Esas versiones se conservan y no se clasifican como basura.
- El bucket R2 visible es `publiex-admin-staging-private`. No se identificó un
  bucket R2 de producción.
- La cuenta visible tiene un widget Turnstile únicamente para el hostname
  `publiex-web-staging.publiex.workers.dev`. No hay widget Turnstile productivo
  identificado.
- Las consultas read-only de `publiex-admin-production` y
  `publiex-web-production` devolvieron el error Cloudflare `10007` indicando
  que esos Workers no existen en la cuenta autenticada.

### Turso

- La sesión autenticada muestra solamente `publiex-admin-staging` y
  `publiex-admin-staging-v2`. No aparece una base productiva empresarial.
- `publiex-admin-staging-v2` conserva el estado staging validado en migración
  `0043`, integridad SQLite correcta, cero violaciones de FK y settings de
  retención finales de 3 meses totales y 30 días de aviso.
- No fue posible comprobar nivel de migración, drift, volumen, backup o
  restauración de una base productiva porque el target no existe en la sesión
  disponible.

### Dominios y rollback actual

- `publiex-admin.publiexmaracaibo.com` no resuelve; no hay superficie productiva
  administrativa verificable.
- `www.publiexmaracaibo.com` responde desde Vercel. Vercel, Supabase y su
  Storage permanecen intactos como producción/rollback vigente.
- Staging respondió en sus hostnames de Workers; esas respuestas no prueban un
  cutover productivo.

## Estado de gates

La Fase 7 de `ROADMAP.md` mantiene pendientes el backup completo de Supabase y
manifest de Storage, la comparación de datos, la creación de recursos
empresariales, la recreación de secretos, la migración repetible de Turso/R2,
los Workers productivos, Access/DNS/SSL, smokes de producción y la restauración
demostrada. También sigue pendiente la operación independiente posterior al
cutover.

Por consecuencia, no existe todavía un target seguro para:

- crear un recovery point productivo verificable;
- aplicar `0001`–`0043` o importar datos y media;
- crear bindings/secrets separados o activar `QUOTE_RETENTION_ENABLED`;
- publicar rutas, conectar DNS o cambiar Access;
- ejecutar smokes sobre datos reales.

## Clasificación residual

| Recurso o dato | Clasificación | Acción durante PROD-A1 |
|---|---|---|
| Workers `publiex-admin` y `publiex-web-staging` | Staging activo | Conservar; no promover ni redeployar |
| Versiones anteriores de esos Workers | Rollback staging | Conservar hasta el período de observación correspondiente |
| `publiex-admin-staging-private` | R2 staging activo | Conservar; no copiar ni borrar |
| `publiex-admin-staging-v2` | Turso staging activo | Conservar en 0043 y 3/30 |
| `publiex-admin-staging` | Histórico/rollback potencial | No borrar hasta demostrar ausencia de dependencias |
| Vercel, Supabase y Storage actuales | Producción/rollback vigente | Mantener intactos |
| Fixture `00151` | Fixture purgado | No quedan filas operativas; permanecen historial de número, ledger, agregado mensual y auditoría requeridos. No había archivo R2 ni tombstone |
| Candidatos huérfanos | Ninguno confirmado | No eliminar recursos, tokens, rutas, bases ni datos |

El token temporal creado para la verificación de staging no se leyó ni se
almacenó; se deja expirar según su plazo. No se ejecuta una invalidación global.

## Plan ordenado cuando exista el target empresarial

Cada paso externo requiere que el dueño confirme el recurso y el alcance
concreto; el rollback debe quedar preparado antes del siguiente paso.

1. Obtener acceso de mínimo privilegio a la cuenta empresarial Cloudflare, la
   organización Turso, R2, Access/Auth0 y DNS, separados de la cuenta personal
   y de staging.
2. Inventariar en modo read-only zonas, DNS/SSL, aplicación Access
   deny-by-default, tenant y callback Auth0, Workers, rutas, bindings, nombres
   de secrets, R2 y Turso. Confirmar que ningún secreto staging se reutiliza y
   demostrar las dependencias de `publiex-admin-staging` antes de considerar su
   retiro.
3. Generar el backup completo de la producción actual y el manifest de
   Storage; crear un recovery point verificable y ejecutar una restauración de
   prueba en un destino aislado.
4. Crear la base Turso de producción empresarial, repetir el backup/restore test
   sobre ese destino y comparar conteos, integridad y checksums antes de
   importar datos operativos.
5. Crear el bucket R2 de producción con binding separado y ejecutar la copia
   mediante manifest, comparando conteos, bytes y SHA-256 antes de publicar
   media.
6. Crear el widget Turnstile productivo dedicado a los hostnames productivos;
   verificar sitekey pública, hostname y secret server-side sin registrarlos en
   Git, navegador o evidencia.
7. Preparar `publiex-admin-production` y `publiex-web-production` con
   configuraciones versionadas y bindings/secrets productivos. Desplegar primero
   a hostnames preview sin rutas públicas y con `QUOTE_RETENTION_ENABLED=false`.
8. Configurar el administrativo con Access deny-by-default y Auth0 BFF según
   la decisión vigente; el Worker público permanece anónimo y sin Access.
9. Ejecutar preflight de migraciones `0001`–`0043` en orden, comparando cada
   checksum y rechazando drift o versiones parciales. Tras aplicar, verificar
   integridad, FK, índices y settings 3/30.
10. Ejecutar smokes preview no destructivos: health, autenticación/Access,
    lecturas de settings, filtro de 30 días y `Mostrar anteriores`, catálogo
    público, WhatsApp y Turnstile dedicado. No hacer elegibles datos reales ni
    ejecutar una purga durante el smoke; cualquier cotización sintética debe
    quedar identificada y cerrarse/cancelarse por su ruta soportada.
11. Con gates aprobados, conectar primero `admin.publiexmaracaibo.com`, observar
    y validar rollback; después conectar `www.publiexmaracaibo.com`, manteniendo
    Vercel/Supabase/Storage como rollback independiente.
12. Activar la retención productiva únicamente después del smoke, confirmar 3/30
    y observar el cron sin forzar fechas. Si falla un gate, restaurar la versión
    previa del Worker y dejar el flag apagado; no revertir migraciones
    destructivamente ni borrar datos históricos.
13. Registrar evidencia, ROADMAP, checks y período de observación. Retirar
    recursos históricos o staging solo con una lista concreta, prueba de no
    dependencia y autorización destructiva separada.

## Resultado

PROD-A1 queda cerrado como auditoría documental. No es evidencia de deploy,
migración, backup, DNS, Access, Turnstile productivo ni cutover. El siguiente
trabajo debe comenzar por aprovisionar e identificar la cuenta empresarial y
completar los gates anteriores; hasta entonces se conservan staging y la
producción Vercel/Supabase actual sin cambios.
