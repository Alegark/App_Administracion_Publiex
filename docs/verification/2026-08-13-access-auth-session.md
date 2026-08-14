# Verificación — autenticación/sesión V1 (Parte A)

- Fecha: 2026-08-13
- Alcance: local; sin cuentas, recursos, secretos ni despliegues remotos
- Arquitectura: Cloudflare Access OTP como login V1; Worker valida el JWT

## Cambios verificados

- `packages/api-contract` añade códigos de error `UNAUTHORIZED`, `FORBIDDEN` y
  `METHOD_NOT_ALLOWED`, además del guard `isSessionResponse`.
- `apps/api-worker/src/access-auth.ts` valida `Cf-Access-Jwt-Assertion`: firma
  RS256 vía JWKS, `iss`, `aud`, `exp` y `type === "app"`, con comportamiento
  fail-closed.
- `apps/api-worker/src/index.ts` expone `GET /api/v1/session` y
  `GET /api/v1/control`, protegidas por Access y con errores 401/405.
- `apps/api-worker/worker-configuration.d.ts` expone `ACCESS_TEAM_DOMAIN` y
  `ACCESS_AUD` como variables de entorno (sin valores).
- `apps/admin-ui/src/app/useSession.ts` consulta `/api/v1/session` y distingue
  `checking` / `authorized` / `unauthorized`.

## Resultado del pipeline

Comando: `pnpm check`

- estructura: 21 rutas requeridas presentes;
- lint: aprobado;
- formato: aprobado;
- TypeScript: aprobado en 5 paquetes;
- tests: 37 aprobados (incluidos 11 nuevos de Access y rutas);
- build React/Vite: aprobado;
- build Worker `--dry-run`: aprobado con binding `ASSETS`;
- scan del bundle del navegador: aprobado, sin marcadores de secretos.

## Decisiones de la Parte A

- No se crea la aplicación Access real ni se fijan secretos; el validador es
  fail-closed cuando `ACCESS_TEAM_DOMAIN` o `ACCESS_AUD` están ausentes.
- El hook `useSession` queda implementado pero no se conecta a la UI hasta que
  exista la aplicación Access, para no mostrar un estado falso de "sin acceso"
  en desarrollo local.
- La autorización en este corte es solo "autenticado por Access"; el esquema
  `users`/`roles` de Turso se difiere a la Fase 3 (decisión pendiente del dueño).

## Rollback

Revertir los archivos de la Parte A y el `ignores` de ESLint si fuera necesario.
No hay datos, recursos ni infraestructura que restaurar. La web pública,
Supabase, Vercel y el scaffold histórico no fueron modificados.

## Siguiente corte sujeto a aprobación

Crear la aplicación Cloudflare Access OTP y los secretos en la cuenta personal
de staging, y después conectar `useSession` a la UI. Requiere aprobación
explícita y no es parte implícita de este corte.
