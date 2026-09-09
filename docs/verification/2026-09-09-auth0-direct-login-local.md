# Verificación local — entrada directa al login Auth0 (2026-09-09)

## Alcance

Se eliminó la pantalla intermedia que exigía pulsar «Continuar al acceso» al
entrar al administrativo sin sesión. `LoginPage` ahora redirige
automáticamente a `/auth/login` con `location.replace`, por lo que el formulario
de correo/usuario y contraseña aparece directamente en Auth0.

La pantalla propia de Publiex se conserva únicamente cuando el callback devuelve
un error o cuando el usuario acaba de cerrar sesión. El retorno de logout se
marca en `sessionStorage` para no iniciar automáticamente otro login. No se
guardan credenciales ni tokens en el navegador.

El servidor Vite de desarrollo reenvía `/auth/*` al Worker local, igual que ya
hacía con `/api/*`; el Worker y Auth0 no se modificaron.

## Evidencia ejecutada

Pruebas focales del acceso y Configuración:

```text
2 archivos, 11 pruebas aprobadas
```

La suite de `LoginPage` cubre la redirección automática al montar, el uso de
`location.replace`, el fallback con `auth_error` y la supresión del login
automático tras logout. TypeScript del Admin UI también pasó.

El pipeline completo `pnpm check` terminó con código 0: estructura, lint,
formato, typecheck, 814 pruebas del workspace e inventario, builds, Wrangler
dry-run y escaneo del bundle quedaron aprobados. El build conserva únicamente
el aviso conocido de chunk grande de Vite.

## Límites y rollback

Este corte es local y no habilita Auth0, no crea secretos, no aplica migraciones,
no cambia Cloudflare ni despliega staging/producción. En desarrollo, el Worker
debe estar levantado y Auth0 configurado para que `/auth/login` complete el
flujo; con Auth0 desactivado la ruta seguirá respondiendo según la configuración
del Worker.

El rollback consiste en revertir este corte; la fundación BFF de Auth0 y el modo
Access de emergencia permanecen intactos.
