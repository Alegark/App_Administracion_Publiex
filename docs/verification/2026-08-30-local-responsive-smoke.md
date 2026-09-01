# Smoke local responsive — panel y catálogo público

Fecha: 2026-08-30  
Alcance: rama de trabajo local, sin despliegue ni cambios en servicios externos.  
Entornos: Vite `admin-ui` en `127.0.0.1:5173` y Worker local en
`127.0.0.1:8787`.

## Resultado

El shell del panel administrativo y la superficie pública `/catalog` cargan
sin errores de consola en escritorio y móvil. No se observó desbordamiento
horizontal: el `scrollWidth` coincidió con el ancho útil en cada viewport.

El panel administrativo presenta `Sesión no validada` y `No se pudo cargar el
resumen` porque la prueba local no incluye una sesión Access; el Worker
respondió `401` en `/api/v1/session` y `/api/v1/dashboard`, que es el resultado
esperado para una ruta privada sin credenciales. El endpoint `/api/v1/health`
respondió `200`. El catálogo público respondió `200` en sus lecturas de
intercambio, banners, categorías y productos.

## Viewports y señales observadas

| Superficie | Viewport | Ancho documento | Señales |
| --- | ---: | ---: | --- |
| Panel `/` | 1280×720 | 1280 | `readyState=complete`, 21 controles interactivos, consola sin errores/avisos |
| Catálogo `/catalog` | 1280×720 | 1265 | `readyState=complete`, consola sin errores/avisos |
| Panel `/` | 393×852 | 393 | navegación inferior visible, 3 elementos fijos inferiores, consola sin errores/avisos |
| Catálogo `/catalog` | 393×852 | 378 | contenido vertical desplazable, `scrollWidth=clientWidth`, consola sin errores/avisos |

La diferencia entre el viewport móvil (393) y el ancho de documento del
catálogo (378) corresponde al scrollbar vertical; no implica overflow
horizontal.

## Fuera de alcance

No se introdujeron datos, no se inició sesión, no se enviaron formularios y no
se modificaron Turso, R2, Cloudflare, DNS, Access, GitHub ni la web pública.
Esta comprobación no sustituye el smoke autenticado de staging.

## Verificación reproducible

- `pnpm.cmd check`: correcto en la revalidación final del 2026-08-30 (estructura,
  lint, formato, typecheck, 634 pruebas, build, Wrangler dry-run y scan del
  bundle). El primer intento dentro del aislamiento falló solo por `spawn EPERM`
  al crear workers de Vitest; la repetición fuera del aislamiento terminó con
  estado 0.
- Navegador local: DOM, viewport y logs de consola consultados en los cuatro
  casos de la tabla.
