# Verificación local — fundación de login Auth0 BFF (2026-09-08)

## Alcance

Se implementó la fundación local del login normal del administrativo, detrás
del flag `AUTH0_ENABLED` y sin tocar tenant, secretos, migraciones remotas ni
despliegues. El modo Access existente permanece disponible cuando el flag está
apagado.

Incluye:

- `/auth/login` con Authorization Code + PKCE, state firmado, nonce y cookie de
  transacción de diez minutos; el secreto de sesión requiere al menos 32
  caracteres;
- `/auth/callback` con intercambio de código, validación de issuer, audience,
  `kid`, firma RS256, expiración y nonce;
- sesión opaca `HttpOnly; Secure; SameSite=Lax`, almacenada como hash en
  `auth_sessions` mediante la migración aditiva `0033`;
- sesión privada con límite absoluto de siete días e inactividad de doce horas;
- logout local revocable y logout del proveedor;
- pantalla de acceso del administrativo que explica correo/usuario y
  contraseña, sin campos de contraseña propios;
- `POST /auth/change-password` autenticado, con respuesta genérica y solicitud
  de enlace de un solo uso al endpoint de Auth0;
- acción «Cambiar contraseña» en Configuración con estados pendiente/enlace
  enviado/error;
- roles y permisos vacíos en modo Auth0, sin autoaprovisionamiento ni empleados.

## Evidencia ejecutada

Primero se ejecutaron las pruebas nuevas contra el Worker sin la implementación:
los casos de login devolvieron `404` frente al `302` esperado. Después de la
implementación, la misma suite quedó en verde:

```text
pnpm exec vitest run apps/api-worker/src/auth0.test.ts \
  apps/api-worker/src/index.test.ts --pool=threads --no-file-parallelism
2 archivos, 82 pruebas aprobadas
```

La regresión UI focal también quedó en verde:

```text
pnpm exec vitest run apps/admin-ui/src/app/LoginPage.test.tsx \
  apps/admin-ui/src/features/settings/SettingsPage.test.tsx \
  --pool=threads --no-file-parallelism
3 archivos, 20 pruebas aprobadas
```

TypeScript del Worker y del Admin UI pasó con `tsc --noEmit` en sus respectivos
proyectos. La ejecución fuera del sandbox fue necesaria porque Vitest no pudo
crear sus workers dentro del sandbox (`spawn EPERM`); ese bloqueo de ejecución
no representa un fallo de las pruebas.

El pipeline completo `pnpm check` también terminó con código 0: estructura,
lint, formato, typecheck, 798 pruebas del workspace y 8 de inventario (806
comprobaciones), builds,
Wrangler dry-run y escaneo del bundle (sin marcadores de secretos) quedaron
aprobados. El build solo conserva el aviso conocido de chunk grande de Vite;
no bloquea el gate.

## Límites de esta evidencia

No demuestra todavía un login remoto: faltan tenant Auth0, callbacks permitidos,
usuario propietario, secretos Worker, migración Turso staging, despliegue y
smoke navegador. Tampoco se han activado registro público, roles, MFA, dominio
personalizado ni producción. Esas acciones requieren el gate remoto separado
registrado en `ROADMAP.md`.
