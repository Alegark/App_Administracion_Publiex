# Gate de sesión Auth0 en staging

Fecha: 2026-09-09  
Alcance: evitar que el shell administrativo se pinte mientras el Worker
comprueba la sesión y conservar el acceso Auth0 para una sesión no autorizada.

## Cambio verificado

El commit `56f4c76` añade un estado visual neutral para `checking`. Mientras
`/api/v1/session` no responde, la aplicación muestra únicamente
«Comprobando sesión…» y no monta el shell ni sus módulos. Cuando la respuesta
es `unauthorized`, se conserva el redirect directo a `/auth/login`; el shell
solo se monta después de una sesión `authorized`.

La prueba focal `SessionGate.test.tsx` cubre ambos estados y confirma que el
shell no aparece durante la comprobación ni antes del redirect de Auth0.

## Verificación local

`pnpm check` pasó después del cambio: estructura, lint, formato, typecheck,
build, Wrangler dry-run, escaneo del bundle y 816 pruebas/comprobaciones (73 de
contrato API, 10 de dominio, 22 de UI, 379 de admin-ui, 324 del Worker y 8 de
inventario). La ejecución focal de Auth0 pasó 7 pruebas en
`SessionGate.test.tsx` y `LoginPage.test.tsx`.

## Staging

Se publicó el mismo commit en el Worker `publiex-admin`, versión
`3f9bb6fa-6faf-461a-ab18-3abb551928b4`, mediante Wrangler con `--keep-vars`.
No se cambiaron secretos, bindings, datos, migraciones ni producción.

El smoke remoto sin sesión llegó a Auth0 Universal Login y mostró los campos de
correo, contraseña, recuperación y continuar. La pestaña autenticada de staging
se mantuvo activa en `/web` con el administrativo operativo.

La inspección visual local en `127.0.0.1` quedó bloqueada por la política del
navegador (Browser Guard); el comportamiento del gate queda cubierto por la
prueba focal, la revisión del código y el smoke remoto. Debe repetirse en un
navegador permitido si se requiere evidencia visual pixel a pixel.

## Rollback

Si fuera necesario revertir solo staging, se puede volver a publicar la versión
anterior `e25fdcbd-18a2-4685-8f92-eac3563b9075`. No se ejecutó rollback.
