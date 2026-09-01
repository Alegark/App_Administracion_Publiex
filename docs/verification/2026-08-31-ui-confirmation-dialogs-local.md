# Confirmaciones de acciones destructivas (local)

**Fecha:** 2026-08-31  
**Entorno:** local, sin despliegue ni escritura en servicios remotos  
**Alcance:** Página web, Banners y gestión de media.

## Resultado

- Guardar la tasa, eliminar un banner y retirar la imagen de un banner usan el
  `Modal` propio de la aplicación.
- Productos conserva el mismo patrón para eliminar imágenes.
- Cada diálogo muestra la consecuencia, ofrece `Cancelar` y confirma solo tras
  una acción explícita. El estado ocupado bloquea acciones duplicadas.
- Se eliminaron las llamadas productivas a `window.confirm`; los datos de
  revisión se conservan al ejecutar las mutaciones para mantener el control
  optimista.

## Evidencia

- Suite `@publiex/admin-ui`: 60 archivos y 316 pruebas aprobadas, incluidas las
  interacciones de Banners y Productos.
- TypeScript del frontend aprobado.
- Build `pnpm.cmd --filter @publiex/admin-ui build` aprobado; Vite solo mantiene
  el aviso existente de chunk mayor a 500 kB.
- Prettier y ESLint sobre los archivos del corte aprobados.
- Pipeline integrado `pnpm.cmd check` aprobado: estructura, lint, formato,
  TypeScript, pruebas de workspace, inventario, build y escaneo del bundle;
  el bundle final no contiene marcadores de secretos.

## Límites

Este corte no cambia contratos, esquema, R2, Turso, staging ni producción. Los
smokes autenticados remotos y los despliegues permanecen en los gates de
`ROADMAP.md`.
