# Verificación — sesión de Cloudflare Access del administrativo

- Fecha: 2026-09-08
- Cuenta: Publiex, aplicación `Publiex Admin`
- Dominio protegido: `publiex-admin.publiex.workers.dev`

## Cambio aplicado

- Sesión global de Access: de `12 hours` a `1 week`.
- Sesión de la aplicación `Publiex Admin`: de `12 hours` a `1 week`.
- La política legacy `Owner allowlist` conserva `Same as application session
  timeout`, por lo que hereda una semana.

## Sin cambios

- Proveedor de identidad y allowlist permanecen iguales.
- No se activó WARP/Cloudflare One Client.
- No se activó MFA adicional.
- No se modificó la web pública, DNS, Worker, Turso, R2 ni secretos.

La duración más larga reduce la frecuencia de reautenticación, pero amplía la
ventana de una sesión robada. Cloudflare permite controlar la duración global,
por aplicación y por política en su [documentación de gestión de sesiones](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/).
