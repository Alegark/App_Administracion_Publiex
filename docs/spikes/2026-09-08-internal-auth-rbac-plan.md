# Propuesta — autenticación interna y roles del administrativo

- Fecha: 2026-09-08
- Estado: propuesta documental; no aprobada para implementación
- Preparada por: Sol
- Alcance: administrativo Publiex; la web pública, Supabase, Vercel y
  `publiex-web-*` quedan fuera.

## Objetivo

Permitir que el administrador agregue empleados y limite sus operaciones sin
crear otro sistema de contraseñas. Cloudflare Access seguirá siendo la única
autoridad de autenticación, expiración, revocación y recuperación de sesiones.
El Worker validará el JWT de Access y resolverá la autorización interna en
Turso, siempre deny-by-default.

## Decisiones propuestas

- Usar exclusivamente el `sub` validado del JWT como identidad externa; nunca
  autorizar por correo, nombre o headers enviados por el navegador.
- No crear contraseñas, sesiones, refresh tokens ni autoaprovisionamiento en el
  primer login.
- Exigir en cada solicitud privada: JWT válido, `admin_users.status = active` y
  el permiso requerido por la ruta.
- Un usuario desconocido, deshabilitado, sin rol o con Turso indisponible falla
  cerrado (`403` o `503` sanitizado, respectivamente).
- React solo presenta permisos ya calculados; la decisión de seguridad vive en
  el Worker.
- No dar de baja ni revocar automáticamente identidades en Cloudflare Access;
  onboarding y revocación son pasos operativos separados y auditados.

## Persistencia mínima propuesta

Migración aditiva, con número pendiente de confirmar al abrir el corte:

- `admin_users`: `id`, `access_sub` único, `status`, nombre visible,
  `email_snapshot` opcional, revisión y fechas/actores de auditoría.
- `roles`: código estable, nombre, `is_system` y fechas.
- `permissions`: código estable y descripción.
- `user_roles`: clave compuesta usuario/rol, fecha y actor asignador.
- `role_permissions`: clave compuesta rol/permiso.

No se almacenan contraseñas, cookies, JWT, sesiones ni dispositivos. Las
asignaciones y revocaciones usan la auditoría existente después de persistir
exitosamente.

## Contexto y contrato de autorización

El Worker construirá un contexto interno equivalente a:

```ts
type AuthorizationContext = {
  accessSub: string;
  userId: string;
  roles: string[];
  permissions: string[];
};
```

Orden obligatorio: validar firma/issuer/audience/expiración y `sub`; consultar
el usuario interno; exigir estado activo; resolver roles y permisos; comprobar
el permiso de la ruta; validar la entrada; ejecutar la operación; auditar las
mutaciones exitosas.

## Endpoints propuestos

- `GET /api/v1/session`: identidad interna, roles y permisos allowlisted; nunca
  devuelve JWT ni credenciales.
- `GET /api/v1/admin/roles`: requiere `users.read`.
- `GET /api/v1/admin/users`: requiere `users.read`.
- `POST /api/v1/admin/users`: requiere `users.manage` e `Idempotency-Key`.
- `PUT /api/v1/admin/users/{id}/roles`: requiere `users.manage`, `If-Match` e
  `Idempotency-Key`.
- `POST /api/v1/admin/users/{id}/revoke`: requiere `users.revoke`; deshabilita
  sin borrar historia y protege al último propietario.
- `POST /api/v1/admin/users/{id}/restore`: reactivación explícita; no ocurre
  por volver a iniciar sesión.

No se añade `DELETE` para conservar historial y auditoría.

## Fases y gates

1. **Decisión:** aprobar el cambio de alcance, roles/permisos, bootstrap,
   tratamiento de PII y retención; enmendar `SPECS.md` y crear un ADR que
   complemente ADR-0003.
2. **Persistencia:** migración aditiva e índices; probar esquema vacío y actual;
   sembrar solo códigos aprobados; export/backup previo antes de staging.
3. **Autorización:** separar validación Access, resolución de usuario y permiso;
   aplicar matriz ruta → permiso; ampliar `/api/v1/session`.
4. **Gestión:** alta, listado, roles, revocación y restauración con validación,
   idempotencia, revisión optimista y auditoría posterior al éxito.
5. **UI:** gestión en Configuración con estados de carga, vacío, error,
   conflicto, sin permiso y usuario deshabilitado; revisión desktop/móvil.
6. **Staging:** identidades sintéticas; probar propietario, empleado limitado,
   desconocido, revocado, caída de Turso y aislamiento de la web pública.
7. **Producción:** aprobación separada, export de Turso, bootstrap sin hardcodear
   `sub`, promoción por SHA y smoke autenticado antes de agregar empleados.

## Pruebas obligatorias

- JWT inválido, `sub` vacío, usuario desconocido, deshabilitado y activo.
- Permiso correcto/incorrecto por endpoint; prohibición de fallback por email.
- `401`, `403` y `503` sanitizados, sin revelar existencia de otros usuarios.
- Migración ascendente sobre esquema vacío y actual, compatibilidad del Worker
  anterior y rollback transaccional.
- Idempotencia, `If-Match`, protección del último propietario y auditoría solo
  después del éxito.
- Sin JWT, cookies, secretos ni PII innecesaria en respuestas, logs o caché.
- Regresión de todas las rutas privadas, catálogo público anónimo, Access logout,
  aislamiento de entornos y `pnpm check`.

## Riesgos y rollback

- **Último propietario bloqueado:** bootstrap previo y regla que impida dejar
  cero propietarios activos.
- **Desalineación Access/Turso:** deny-by-default, operación en dos pasos y
  checklist de reconciliación; nunca autoactualizar un `sub` cambiado.
- **Turso caído:** `503` cerrado, sin autorización por fallback.
- **Migración incompatible:** tablas aditivas, Worker anterior como rollback y
  no borrar tablas destructivamente.
- **Escalada desde React:** todos los permisos se recalculan y exigen en el
  Worker.

## Decisiones que debe aprobar el dueño

1. Sacar los roles internos del futuro y permitirlos dentro de V1.
2. Nombres y matriz exacta de roles/permisos.
3. Bootstrap seguro del primer `access_sub` por entorno.
4. Si se guarda `email_snapshot`/nombre y durante cuánto tiempo.
5. Quién puede agregar, asignar, revocar y restaurar empleados.
6. Reglas sobre auto-revocación, auto-cambio de rol y último propietario.
7. Retención/exportación de eventos de seguridad y de intentos denegados.
8. Si la primera entrega incluye UI o solo esquema, middleware y endpoints.
9. Autorización separada para migraciones remotas, Access, secretos y producción.

Hasta cerrar estas decisiones, este documento no autoriza cambios de esquema,
Worker, UI, Access, Turso, R2, secretos ni despliegues.

