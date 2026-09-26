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

## Prueba

`App.sidebar.test.tsx`: desde `/orders`, el botón queda antes de Pedidos; al
pulsarlo la ruta pasa a `/` y `aria-current` queda en `page`.

## Gates

`pnpm check` del corte. Sin revisión visual de maqueta: el cambio es un ítem
de menú con el mismo estilo `.nav-item` que el resto del sidebar.
