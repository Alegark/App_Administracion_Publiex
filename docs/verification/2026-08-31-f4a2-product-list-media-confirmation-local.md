# F4-A2 — portada en listado y confirmación de eliminación (local)

**Fecha:** 2026-08-31  
**Entorno:** local, sin despliegue ni escritura en staging  
**Alcance:** seguimiento visual y de interacción del módulo administrativo de Productos.

## Resultado

- El listado de Productos recibe únicamente metadatos seguros de la portada
  (`media_id`, ALT y dimensiones) desde el Worker. La tarjeta construye la URL
  privada de contenido y muestra la imagen con `loading="lazy"`, dimensiones
  explícitas y `object-fit: cover`.
- Si no existe portada o la lectura falla, la tarjeta conserva un fallback
  accesible y no expone `r2_key` ni otra clave interna de R2.
- El gestor de imágenes muestra la vista previa privada y reemplaza el
  `window.confirm` del navegador por el `Modal` de la aplicación, con cancelar,
  confirmar, estado ocupado y texto de pérdida claro.
- Al cambiar la portada de una tarjeta existente, el estado de error de la
  imagen se reinicia para permitir el nuevo intento de carga.

## Evidencia automatizada

- `pnpm.cmd --filter @publiex/api-contract test -- --pool=threads --maxWorkers=1` — 13 archivos, 61 pruebas aprobadas.
- `pnpm.cmd --filter @publiex/api-worker test -- --pool=threads --maxWorkers=1 apps/api-worker/src/product-repository.test.ts` — suite del paquete, 29 archivos, 246 pruebas aprobadas; incluye selección de portada sin `r2_key`.
- `pnpm.cmd --filter @publiex/admin-ui test -- --pool=threads --maxWorkers=1 src/features/products/ProductsPage.test.tsx src/features/products/ProductMediaManager.interaction.test.tsx` — suite del paquete, 59 archivos, 315 pruebas aprobadas.
- TypeScript aprobado para `@publiex/api-contract`, `@publiex/api-worker` y `@publiex/admin-ui`.
- ESLint sobre los archivos modificados y Prettier sobre el corte aprobados.
- `pnpm.cmd --filter @publiex/admin-ui build` aprobado; Vite conserva únicamente el aviso preexistente de chunk mayor a 500 kB.
- Detector visual Impeccable sobre los cuatro objetivos modificados: `[]` (sin hallazgos).
- Revalidación focal posterior (31-08-2026): `ProductsPage.test.tsx`,
  `ProductMediaManager.test.tsx`, `ProductMediaManager.interaction.test.tsx` y
  `Select.test.tsx` — 4 archivos y 8 pruebas aprobadas. La primera ejecución
  dentro del sandbox devolvió `EPERM` al resolver rutas de Vite; la repetición
  fuera del sandbox terminó correctamente y no cambió archivos ni servicios.
- Regresión del Worker añadida para el listado autenticado: con una portada
  `ready`, la respuesta conserva `media_id`, ALT y dimensiones, pero no incluye
  `r2_key`. La suite focal de `apps/api-worker/src/index.test.ts` quedó en 56
  pruebas aprobadas.

## Límites y siguiente paso

Esta evidencia no demuestra un despliegue remoto ni la disponibilidad de los
objetos en R2 de staging. El smoke autenticado y la reconciliación de F4-A2
siguen gobernados por sus gates remotos en `ROADMAP.md`. El siguiente smoke
visual debe comprobar en navegador autenticado una tarjeta con portada, un
producto sin portada, error de lectura y el diálogo de eliminación en escritorio
y móvil antes de publicar.
