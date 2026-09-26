# Verificación — botón Dashboard en el menú

- Fecha: 2026-09-25
- Alcance: sidebar de escritorio, resumen del dashboard y publicación del
  Worker de staging. Sin migraciones remotas, secretos ni producción.

## Cambio

El menú de escritorio no listaba Dashboard; solo el logo «Publiex» volvía a
`/`. Se agregó el primer ítem «Dashboard», con icono `LayoutDashboard`, activo
cuando la ruta es `/`. En móvil la barra sigue mostrando «Inicio» y «Más» no
repite Dashboard, porque ese id ya está en la navegación primaria.

El resumen del dashboard se reorganizó con los mismos datos:

- Cuatro tarjetas. Ventas del mes usa fondo `--brand-blue` y texto blanco.
- El gráfico tiene eje vertical de monto y eje horizontal de día. Cada barra
  indica día, monto y cantidad de pedidos.
- Alertas a la derecha del gráfico; pedidos pendientes y actividad debajo.
- En móvil: ventas, tres cifras, acciones y actividad; el gráfico queda al final.
- No se repite la franja de clientes inactivos.

## Prueba

`App.sidebar.test.tsx`: desde `/orders`, el botón queda antes de Pedidos; al
pulsarlo la ruta pasa a `/` y `aria-current` queda en `page`.

## Gates

`pnpm check` del corte. El resumen se revisó en local con mock en
`127.0.0.1:5173`: eje `$0.00`–`$60.00` y tarjeta de ventas invertida.

## Staging

- Cuenta `f999898998ad98b3625d53cf11a91d0d`.
- Worker `publiex-admin` en `https://publiex-admin.publiex.workers.dev`.
- SHA `e62cf8fc5944790f4dd6b89741264aac3164de17` (merge del PR #94).
- Versión nueva: `c03708c1-f5bf-4ee7-91ef-85712caaaa4c`.
- Rollback: `3c9dad88-0799-4d53-983b-56cd30c2fc6c`.
- Comando: `wrangler deploy --config wrangler.jsonc --keep-vars`.
- Sin migraciones. Smoke: `GET /api/v1/health` 200, `GET /` 200,
  `GET /api/v1/quotes` sin sesión 401, `GET /api/v1/catalog/exchange-rate` 200.
