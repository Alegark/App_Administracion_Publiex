# Verificación local — selector visual de opciones

Fecha: 2026-08-31  
Entorno: workspace local, sin cambios en staging ni producción.

## Alcance

El primitivo compartido `@publiex/ui` reemplaza el menú nativo visible de
`<select>` por un listbox propio de Publiex. Conserva un `<select>` oculto para
la semántica de formulario y la compatibilidad de `name`, `required` y
`value/onChange`, pero el control que usa la persona es un combobox estilizado.

El control ofrece foco visible, opciones seleccionadas/deshabilitadas, targets
de 44 px en móvil, navegación con flechas/Home/End, confirmación con Enter o
Espacio, Escape y cierre al pulsar fuera. Respeta `prefers-reduced-motion` y
mantiene el texto de ayuda/error del sistema visual.

## Superficies cubiertas

- Productos: categoría y base de días.
- Pagos: filtro de método.
- Informes: período.
- Configuración: método de cada cuenta de pago.
- Cualquier superficie futura que reutilice `Select` recibe el mismo patrón sin
  duplicar estilos.

## Evidencia

- `Select.test.tsx`: 2 pruebas de interacción; clic y teclado actualizan el
  valor controlado y cierran el listbox.
- Suite de primitivas UI: 19/19 pruebas.
- Smoke de navegador local en `/reports`: el combobox abrió las seis opciones,
  permitió elegir `Rango personalizado` y mostró sus dos campos de fecha; el
  único `<select>` presente quedó oculto (`aria-hidden=true` y clase
  `publiex-select__native`).
- Smoke responsive en 393×852: el trigger midió 298×44 px, el listbox 298 px
  de ancho con opciones de 44 px, y el documento quedó en 378 px sin overflow
  horizontal.
- Revalidación focal de Configuración y Select: 2 archivos y 7 pruebas
  aprobadas (`SettingsPage.test.tsx` y `Select.test.tsx`).
- Revalidación de integración posterior: `@publiex/admin-ui` pasó
  `typecheck` y `build` (1.813 módulos transformados); se conserva únicamente
  el aviso conocido de Vite por el chunk principal mayor a 500 kB.
- `pnpm.cmd check`: estructura, lint sin errores ni avisos, formato, typecheck,
  675 pruebas del workspace, 2 del manifest, build Vite/Wrangler dry-run y
  escaneo del bundle sin marcadores de secretos.

## Límites y rollback

- El cambio es local y no modifica contratos, Turso, R2, Access ni despliegues.
- El rollback consiste en restaurar `Select.tsx` y `select.css` al selector
  nativo anterior y retirar `Select.test.tsx`; no requiere migraciones.
- El popup sigue siendo HTML/CSS del navegador y no pretende cambiar el teclado
  nativo del sistema operativo; la lista visible dentro de la aplicación ya no
  usa el menú predeterminado del navegador.
