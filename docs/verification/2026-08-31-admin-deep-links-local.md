# Verificación local — rutas profundas del administrativo

Fecha: 2026-08-31  
Entorno: workspace local, sin cambios en staging ni producción.

## Alcance

El shell administrativo ahora deriva el módulo inicial desde la ruta del
navegador y sincroniza las navegaciones internas con `history.pushState`. Las
rutas administrativas principales quedan estables (`/products`, `/orders`,
`/quotes`, `/customers`, `/payments`, `/marketing`, `/web`, `/reports` y
`/settings`), junto con `/orders/new` y `/quotes/new`. Las rutas anidadas de un
módulo conservan su módulo padre, y `popstate` restaura el módulo correcto al
usar atrás/adelante. Las rutas públicas `/catalog` continúan reservadas para
la aplicación de catálogo transitoria.

## Evidencia

- Prueba focal `App.navigation.test.ts`: 4/4 pruebas, incluyendo `/products`,
  rutas anidadas, acciones nuevas y separación de `/catalog`.
- Smoke de navegador local en `http://127.0.0.1:5173/products`: la carga directa
  mostró el encabezado `Productos`; al navegar a Pedidos la URL pasó a
  `/orders`, y atrás/adelante restauró cada módulo correspondiente.
- Sin API local levantada: los estados `Sin conexión` y `Sesión no validada`
  fueron esperados y no se interpretan como smoke autenticado.
- `pnpm.cmd check`: estructura (21 rutas), lint sin errores ni avisos, formato,
  typecheck, 675 pruebas del workspace, 2 del manifest, builds Vite/Wrangler
  dry-run y `scan:bundle` sin marcadores de secretos. Los helpers de rutas se
  mantienen en `app-routes.ts` para que el refresco rápido de React no reporte
  exports no relacionados con componentes.

## Límites y rollback

- No se tocaron Turso, R2, Cloudflare Access, staging, producción ni datos.
- No se cambió el contrato público ni se incluyó el shell administrativo en
  `/catalog`.
- El rollback consiste en retirar el mapa de rutas y el listener `popstate` de
  `apps/admin-ui/src/app/App.tsx`, junto con su prueba; no requiere migraciones
  ni cambios externos.
