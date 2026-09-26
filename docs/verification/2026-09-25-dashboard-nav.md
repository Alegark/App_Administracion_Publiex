# Verificación — botón Dashboard en el menú

- Fecha: 2026-09-25
- Alcance: sidebar de escritorio en `apps/admin-ui/src/app/App.tsx` y
  `App.sidebar.test.tsx`. Sin despliegue, migraciones, `wrangler` ni secretos.
  El resumen del dashboard no cambia.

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

`pnpm check` del botón. El resumen se revisó en local con mock en
`127.0.0.1:5173`: eje `$0.00`–`$60.00` y tarjeta de ventas invertida. El
despliegue a staging queda en un registro posterior.
