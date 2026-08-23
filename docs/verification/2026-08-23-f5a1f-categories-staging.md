# F5-A1f y Categorías — despliegue y smoke de staging

Fecha: 2026-08-23

## Despliegue

- Se construyó y desplegó desde un worktree temporal aislado del commit exacto
  `833958ee3790919b25e9153ad037900379c32772`.
- Cloudflare aceptó 35 assets, subió 2 modificados y conservó las variables del
  Worker mediante `--keep-vars`.
- URL: `https://publiex-admin.publiex.workers.dev`.
- Versión Worker: `ae19d4f4-50d6-4720-b164-2ed661bc04e8`.
- El worktree, sus dependencias y el build temporal fueron retirados después del
  smoke; el árbol principal no se sustituyó ni se limpió.

## Smoke autenticado

- La aplicación mostró `Disponible` y `Sesión activa`.
- Cotizaciones cargó el detalle `00001`, revisión 5, con su línea, contacto y
  total USD 21.00.
- Categorías cargó la taxonomía existente y permitió crear
  `[SMOKE] Categoría 20260823` con slug `smoke-categoria-20260823`.
- La categoría se editó a `[SMOKE] Categoría editada 20260823`; la recarga de la
  lista confirmó la persistencia.
- Como la interfaz no ofrece eliminación, el registro ficticio quedó inactivo y
  la segunda recarga confirmó ese estado.

## Límites y rollback

- No se desplegó F5-B1a ni se ejecutó `0014_orders` en Turso.
- Producción, web pública, Supabase y R2 permanecieron intactos.
- Ante una regresión, el rollback indicado es la versión Worker anterior
  `ff11f722-bd7a-4a1e-b2c4-1c4d8c72835a`.

## Resultado

El despliegue y el smoke de F5-A1f/Categorías quedan aprobados en staging.
