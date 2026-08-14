# Verificación — primer corte de fundaciones online

- Fecha: 2026-08-13
- Alcance: local; sin cuentas, recursos, secretos ni despliegues remotos
- Arquitectura: Workers Static Assets + Worker/API, Turso futuro y R2 futuro

## Cambios verificados

- `apps/api-worker` expone `GET /api/v1/health` y configura Static Assets.
- `packages/domain` conserva dinero como enteros y acepta cero como precio válido.
- `packages/api-contract` define salud, sesión/control y error uniforme.
- `admin-ui` consulta `/api/v1/health` y muestra estado real del servicio.
- Las dependencias npm de Tauri se retiraron; `src-tauri` y crates históricos se
  mantienen congelados y sin modificaciones funcionales.
- No existe configuración de Turso, R2, Access, cuenta o ruta remota.
- El bundle del navegador no contiene marcadores de secretos conocidos.

## Resultado del pipeline

Comando: `pnpm check`

- estructura: 21 rutas requeridas presentes;
- lint: aprobado;
- formato: aprobado;
- TypeScript: aprobado en 5 paquetes;
- tests: 25 aprobados;
- build React/Vite: aprobado;
- build Worker `--dry-run`: aprobado con binding local `ASSETS`;
- scan del bundle: aprobado;
- smoke local: `/api/v1/health` devolvió `publiex-admin`, estado `ok` y
  `request_id`; la SPA respondió HTTP 200 y contiene el contenedor `#root`.

## Rollback

Revertir `apps/api-worker`, `packages/domain` y los cambios de contratos/UI. No
hay datos ni infraestructura que restaurar. La web pública, Supabase, Vercel,
DNS, GitHub y el scaffold histórico no fueron modificados.

## Siguiente corte sujeto a aprobación

Diseñar e implementar Cloudflare Access OTP y las rutas privadas
`/api/v1/session` y `/api/v1/control`. Antes de ese corte se debe presentar el
cambio exacto, riesgos, verificación y rollback; no crear recursos remotos ni
secretos como parte implícita del trabajo.
