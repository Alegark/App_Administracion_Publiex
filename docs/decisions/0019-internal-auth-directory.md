# ADR-0019 — Directorio interno deny-by-default sobre Cloudflare Access

- Estado: supersedida el 2026-09-08 por `ADR-0020`; se conserva como rollback
- Fecha: 2026-09-08
- Relacionado con: `docs/decisions/0003-access-session-boundary.md`, `SPECS.md` §33, `ROADMAP.md`

> Esta decisión documenta la fundación Access/RBAC anterior. No gobierna el
> login normal mientras `AUTH0_ENABLED=true`; sus migraciones y su flag quedan
> inertes y solo sirven para rollback durante el cutover.

## Contexto

Cloudflare Access ya autentica al administrador, pero el Worker trataba a
cualquier JWT válido como propietario. El siguiente corte necesita conservar
Access como autoridad de sesión y dejar preparado el aislamiento de empleados
sin crear contraseñas, sesiones paralelas o credenciales en el navegador.

## Decisión

- V1 conserva un único propietario activo (`owner_admin`). La UI para agregar
  empleados queda fuera de este corte, aunque el esquema ya soporta la
  relación usuario → roles → permisos.
- El Worker valida primero firma, issuer, audience, expiración y `sub` de
  Cloudflare Access. Con `INTERNAL_AUTH_ENABLED=true`, después exige un
  `admin_users.access_sub` activo y el permiso `admin.access` en Turso.
- El correo del JWT nunca autoriza. `email_snapshot` es opcional y solo sirve
  como dato de referencia para el directorio.
- El modo interno se habilita únicamente después de aplicar la migración
  `0032_internal_auth_rbac.sql` y ejecutar el bootstrap explícito del
  propietario en el entorno objetivo.
- El bootstrap es idempotente, no reanima usuarios deshabilitados y registra
  la operación en `audit_log`. No existe `DELETE` ni autoaprovisionamiento por
  el primer login.
- Si Turso no responde, la autorización falla con `503` sanitizado; si el
  usuario no existe, está deshabilitado, no tiene rol o no tiene el permiso,
  falla con `403` sanitizado.

## Consecuencias

- El Worker puede aplicar autorización uniforme sin duplicar una identidad ni
  exponer secretos.
- El despliegue puede hacerse de forma compatible: el flag permanece apagado
  hasta que staging tenga esquema y bootstrap; el contrato permite una
  respuesta de sesión legacy durante la transición, aunque el Worker nuevo
  devuelve permisos.
- La matriz granular por módulo, el alta/revocación/restauración de empleados,
  la regla del último propietario y la UI de gestión quedan para otro corte.

## Rollback

Mantener el flag apagado conserva el comportamiento Access-only anterior. La
migración es aditiva y no elimina tablas ni datos existentes; no se ejecuta en
Turso remoto como parte de este corte.
